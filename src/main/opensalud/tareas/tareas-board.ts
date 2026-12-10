import type { PruebasConfig } from '../../../shared/opensalud/opensalud-config'
import type { ActionResult } from '../../../shared/opensalud/pipelines/pipelines-types'
import {
  toMentionRow,
  toNote,
  toTaskDetail,
  toTaskRow,
  toWorkItems,
  workItemKey,
  type WorkItem
} from '../../../shared/opensalud/tareas/tareas-map'
import {
  epicsProjectPath,
  mrWorkItem,
  sortByUpdated,
  wantedWorkItems,
  workItemBatches,
  type LinkedMr,
  type WorkItemBatch
} from '../../../shared/opensalud/tareas/tareas-rules'
import type {
  AssignedTasks,
  CommentResult,
  EpicRef,
  IssueDetail,
  LabelColor,
  Listed,
  MentionRow
} from '../../../shared/opensalud/tareas/tareas-types'
import {
  glabAction,
  glabFailure,
  glabGet,
  glabGetAll,
  glabGraphqlLenient,
  glabPost,
  isJson,
  str,
  type Json
} from '../glab-api'

const MENTION_ACTIONS = ['mentioned', 'directly_addressed']
// Most recently updated first, so the 500-row cap drops the stalest rows, not the oldest-created ones.
const ASSIGNED_QUERY = 'scope=assigned_to_me&state=opened&order_by=updated_at&sort=desc'
const enc = encodeURIComponent

const present = <T>(items: (T | null)[]): T[] => items.flatMap((item) => (item ? [item] : []))

// `first` keeps GitLab's complexity count at the real size of each alias instead of its default page of 100.
const aliasQuery = ({ alias, project, iids }: WorkItemBatch): string =>
  `${alias}: project(fullPath: ${JSON.stringify(project)}) { workItems(iids: ${JSON.stringify(iids.map(String))}, first: ${iids.length}) { nodes { iid title webUrl widgets(onlyTypes: [HIERARCHY, LABELS]) { type ... on WorkItemWidgetHierarchy { parent { iid title webUrl namespace { fullPath } } } ... on WorkItemWidgetLabels { labels { nodes { title color textColor } } } } } } }`

/**
 * Title, url, labels and parent epic of every work item wanted, in one GraphQL query with an alias per project.
 * An alias GitLab answers with null (a project it will not show) leaves those rows bare; an answer without `data` throws.
 */
async function loadWorkItems(
  host: string,
  wanted: Map<string, number[]>,
  epicsPath: string
): Promise<Map<string, WorkItem>> {
  const batches = workItemBatches(wanted)
  if (batches.length === 0) {
    return new Map()
  }
  const { data, errors } = await glabGraphqlLenient(
    host,
    `query { ${batches.map(aliasQuery).join(' ')} }`
  )
  if (!isJson(data)) {
    throw new Error(errors.join('; ') || 'GitLab did not answer the hierarchy query')
  }
  const aliases = Object.fromEntries(batches.map((batch) => [batch.alias, batch.project]))
  return toWorkItems(aliases, data, epicsPath)
}

function readAssignedMr(raw: Json, cfg: PruebasConfig): LinkedMr | null {
  const row = toTaskRow(raw, 'mr')
  if (!row) {
    return null
  }
  const link = mrWorkItem(
    { title: row.title, description: str(raw.description), branch: str(raw.source_branch) },
    cfg
  )
  return { row, link }
}

/** The epic an MR hangs from: the one it cites, read from the epics project, or the parent of the task it closes. */
function mrEpic(mr: LinkedMr, items: Map<string, WorkItem>, epicsPath: string): EpicRef | null {
  if (mr.link.epicIid !== null) {
    const epic = items.get(workItemKey(epicsPath, mr.link.epicIid))
    return epic ? { iid: mr.link.epicIid, title: epic.title, url: epic.url } : null
  }
  if (mr.link.issueIid === null) {
    return null
  }
  return items.get(workItemKey(mr.row.project, mr.link.issueIid))?.parent ?? null
}

const labelColors = (items: Map<string, WorkItem>): Record<string, LabelColor> =>
  Object.fromEntries(
    [...items.values()].flatMap((item) => item.labels.map((label) => [label.name, label.color]))
  )

/** Open issues and MRs assigned to me, anywhere in the GitLab, with their epic: 2 REST lists + 1 GraphQL. */
export async function loadAssigned(host: string, cfg: PruebasConfig): Promise<AssignedTasks> {
  const epicsPath = epicsProjectPath(cfg)
  const [issues, mrs] = await Promise.all([
    glabGetAll(host, `issues?${ASSIGNED_QUERY}`),
    glabGetAll(host, `merge_requests?${ASSIGNED_QUERY}`)
  ])
  const issueRows = present(issues.rows.map((row) => toTaskRow(row, 'issue')))
  const mrRows = present(mrs.rows.map((row) => readAssignedMr(row, cfg)))
  // Without the hierarchy the list is still useful, only ungrouped and without label colours.
  const items = await loadWorkItems(
    host,
    wantedWorkItems(issueRows, mrRows, epicsPath),
    epicsPath
  ).catch(() => null)
  const rows = [
    ...issueRows.map((row) => ({
      ...row,
      epic: items?.get(workItemKey(row.project, row.iid))?.parent ?? null
    })),
    ...mrRows.map((mr) => ({ ...mr.row, epic: items ? mrEpic(mr, items, epicsPath) : null }))
  ]
  // Offset paging can repeat a row across two pages while the list changes.
  const unique = [...new Map(rows.map((row) => [row.id, row])).values()]
  return {
    rows: sortByUpdated(unique),
    truncated: issues.truncated || mrs.truncated,
    epicsUnavailable: items === null,
    labelColors: items ? labelColors(items) : {}
  }
}

/** Pending todos where someone mentioned or addressed me directly: one list, filtered here (GitLab filters by one action at a time). */
export async function loadMentions(host: string): Promise<Listed<MentionRow>> {
  const list = await glabGetAll(host, 'todos?state=pending')
  const rows = present(list.rows.map(toMentionRow)).filter((row) =>
    MENTION_ACTIONS.includes(row.action)
  )
  // Offset paging can repeat a row across two pages while the list changes.
  const unique = [...new Map(rows.map((row) => [row.todoId, row])).values()]
  return { rows: sortByUpdated(unique), truncated: list.truncated }
}

export const markTodoDone = (host: string, todoId: number): Promise<ActionResult> =>
  glabAction(host, `todos/${todoId}/mark_as_done`)

const issuePath = (ref: { projectPath: string; iid: number }): string =>
  `projects/${enc(ref.projectPath)}/issues/${ref.iid}`

export async function loadDetail(
  host: string,
  ref: { projectPath: string; iid: number }
): Promise<IssueDetail> {
  const [issue, notes] = await Promise.all([
    glabGet(host, issuePath(ref)),
    // Newest first so a long thread keeps its latest comments when the cap is hit; shown oldest first.
    glabGetAll(host, `${issuePath(ref)}/notes?sort=desc&order_by=created_at`)
  ])
  return toTaskDetail(issue, notes.rows.toReversed())
}

/** Posts the comment and hands back the note GitLab created, so the dialog shows it without re-reading the issue. */
export async function postComment(
  host: string,
  input: { projectPath: string; iid: number; body: string }
): Promise<CommentResult> {
  try {
    const note = toNote(await glabPost(host, `${issuePath(input)}/notes`, { body: input.body }))
    return { ok: true, note }
  } catch (error) {
    return glabFailure(error)
  }
}
