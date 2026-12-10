import { asRecord, field, iidOf, jsonList, num, str, strings, type Json } from '../json-read'
import { itemLocator } from './tareas-rules'
import type {
  EpicRef,
  ItemKind,
  LabelColor,
  MentionRow,
  IssueDetail,
  TaskNote,
  TaskRow
} from './tareas-types'

// references.full is "group/project#12" or "group/project!12"
const projectOf = (raw: Record<string, unknown>, url: string): string =>
  str(field(raw.references, 'full')).split(/[#!]/)[0] || itemLocator(url)?.projectPath || ''

export function toTaskRow(raw: unknown, kind: ItemKind): TaskRow | null {
  const row = asRecord(raw)
  const id = num(row.id)
  const iid = num(row.iid)
  const url = str(row.web_url)
  if (!id || !iid || !url) {
    return null
  }
  return {
    id: `${kind}:${id}`,
    kind,
    iid,
    title: str(row.title),
    project: projectOf(row, url),
    url,
    labels: strings(row.labels),
    updatedAt: str(row.updated_at),
    epic: null
  }
}

/** One work item as the aliased hierarchy query describes it. */
export type WorkItem = {
  title: string
  url: string
  labels: { name: string; color: LabelColor }[]
  parent: EpicRef | null
}

/** The key a work item is looked up by: "group/project#12". */
export const workItemKey = (project: string, iid: number): string => `${project}#${iid}`

function toLabels(widget: Json | undefined): WorkItem['labels'] {
  return jsonList(field(field(widget, 'labels'), 'nodes')).flatMap((label) => {
    const name = str(label.title)
    return name === ''
      ? []
      : [{ name, color: { background: str(label.color), text: str(label.textColor) } }]
  })
}

/** The parent as an epic; null when there is none or it lives outside the epics project. */
function toParentEpic(widget: Json | undefined, epicsPath: string): EpicRef | null {
  const parent = asRecord(field(widget, 'parent'))
  const iid = iidOf(parent.iid)
  const url = str(parent.webUrl)
  return iid && url && str(field(parent.namespace, 'fullPath')) === epicsPath
    ? { iid, title: str(parent.title), url }
    : null
}

/**
 * Every work item the aliased query answered, by "project#iid". An alias GitLab answered with null (a project it
 * will not show) contributes nothing; the other aliases still count.
 */
export function toWorkItems(
  aliases: Record<string, string>,
  data: unknown,
  epicsPath: string
): Map<string, WorkItem> {
  const items = new Map<string, WorkItem>()
  for (const [alias, project] of Object.entries(aliases)) {
    for (const node of jsonList(field(field(field(data, alias), 'workItems'), 'nodes'))) {
      const iid = iidOf(node.iid)
      if (!iid) {
        continue
      }
      const widgets = jsonList(node.widgets)
      items.set(workItemKey(project, iid), {
        title: str(node.title),
        url: str(node.webUrl),
        labels: toLabels(widgets.find((widget) => widget.type === 'LABELS')),
        parent: toParentEpic(
          widgets.find((widget) => widget.type === 'HIERARCHY'),
          epicsPath
        )
      })
    }
  }
  return items
}

export function toMentionRow(raw: unknown): MentionRow | null {
  const todo = asRecord(raw)
  const todoId = num(todo.id)
  const url = str(todo.target_url)
  if (!todoId || !url) {
    return null
  }
  return {
    todoId,
    action: str(todo.action_name),
    targetType: str(todo.target_type),
    title: str(field(todo.target, 'title')),
    project: str(field(todo.project, 'path_with_namespace')),
    url,
    author: str(field(todo.author, 'username')) || null,
    updatedAt: str(todo.updated_at)
  }
}

/** A comment written by a person: GitLab's own activity lines ("changed label...") are system notes. */
export function toNote(raw: unknown): TaskNote | null {
  const note = asRecord(raw)
  if (note.system === true || str(note.body).trim() === '') {
    return null
  }
  return {
    id: num(note.id),
    author: str(field(note.author, 'username')),
    body: str(note.body),
    createdAt: str(note.created_at)
  }
}

export function toTaskDetail(issue: unknown, notes: unknown[]): IssueDetail {
  const data = asRecord(issue)
  return {
    title: str(data.title),
    state: str(data.state),
    description: str(data.description),
    author: str(field(data.author, 'username')) || null,
    labels: strings(data.labels),
    assignees: jsonList(data.assignees)
      .map((user) => str(user.username))
      .filter((name) => name !== ''),
    url: str(data.web_url),
    notes: notes.flatMap((raw) => {
      const note = toNote(raw)
      return note ? [note] : []
    })
  }
}
