import type { PruebasConfig } from '../opensalud-config'
import { epicRefs, mrIssueNumber } from '../pruebas/pruebas-rules'
import type { EpicRef, ItemLocator, TaskRow } from './tareas-types'

/** The epics are the issues of the `epics` project of the flow's group (delivery-flow's EPICS_PATH); never a literal. */
export const epicsProjectPath = (cfg: Pick<PruebasConfig, 'group'>): string => `${cfg.group}/epics`

const ITEM = /^\/(.+?)\/-\/(issues|work_items|merge_requests)\/(\d+)$/

/** Host, project and number of a GitLab issue or MR url; null for anything else (group epics, commits...). */
export function itemLocator(url: string): ItemLocator | null {
  try {
    const parsed = new URL(url)
    const match = ITEM.exec(parsed.pathname)
    // Group-level work items and epics live under /groups/…: not a project, so they open in the browser.
    if (!match || match[1].startsWith('groups/')) {
      return null
    }
    return {
      host: parsed.host,
      projectPath: match[1],
      iid: Number(match[3]),
      kind: match[2] === 'merge_requests' ? 'mr' : 'issue'
    }
  } catch {
    return null
  }
}

/** Most recently updated first; a row without a date goes last. */
export function sortByUpdated<T extends { updatedAt: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export type TaskFilter = { labels: string[]; text: string }

/** Rows that carry every chosen label and whose title or project holds the text. */
export function filterTasks(rows: TaskRow[], filter: TaskFilter): TaskRow[] {
  const text = filter.text.trim().toLowerCase()
  return rows.filter(
    (row) =>
      filter.labels.every((label) => row.labels.includes(label)) &&
      (text === '' || `${row.title} ${row.project}`.toLowerCase().includes(text))
  )
}

/** Every label in use, A to Z. */
export const taskLabels = (rows: TaskRow[]): string[] =>
  [...new Set(rows.flatMap((row) => row.labels))].sort((a, b) => a.localeCompare(b))

/** `epic` is null for the rows that have none; `rows` leaves out the epic's own row, which is the header. */
export type TaskGroup = { epic: EpicRef | null; rows: TaskRow[] }

/** Epics first, each with its children; the rows without an epic close the list. Group order follows the first row seen. */
export function groupByEpic(rows: TaskRow[], epicsPath: string): TaskGroup[] {
  const groups = new Map<number, TaskGroup>()
  const loose: TaskRow[] = []
  for (const row of rows) {
    const isEpic = row.kind === 'issue' && row.project === epicsPath && !row.epic
    const epic = isEpic ? { iid: row.iid, title: row.title, url: row.url } : row.epic
    if (!epic) {
      loose.push(row)
      continue
    }
    const group = groups.get(epic.iid) ?? { epic, rows: [] }
    if (!isEpic) {
      group.rows.push(row)
    }
    groups.set(epic.iid, group)
  }
  return loose.length > 0 ? [...groups.values(), { epic: null, rows: loose }] : [...groups.values()]
}

/** Where an assigned MR hangs: the epic it cites, or the local issue it closes (description first, branch number as a hint). */
export type MrLink = { epicIid: number | null; issueIid: number | null }
export type LinkedMr = { row: TaskRow; link: MrLink }

export function mrWorkItem(
  mr: { title: string; description: string; branch: string },
  cfg: PruebasConfig
): MrLink {
  const [epicIid = null] = epicRefs(`${mr.title}\n${mr.description}`, cfg)
  return { epicIid, issueIid: epicIid === null ? mrIssueNumber(mr) : null }
}

/** The work items the Assigned view needs from the hierarchy: every assigned issue, the issue each MR closes and the epic each MR cites. */
export function wantedWorkItems(
  issues: TaskRow[],
  mrs: LinkedMr[],
  epicsPath: string
): Map<string, number[]> {
  const wanted = new Map<string, Set<number>>()
  const want = (project: string, iid: number): void => {
    wanted.set(project, (wanted.get(project) ?? new Set<number>()).add(iid))
  }
  for (const row of issues) {
    want(row.project, row.iid)
  }
  for (const { row, link } of mrs) {
    if (link.epicIid !== null) {
      want(epicsPath, link.epicIid)
    }
    if (link.issueIid !== null) {
      want(row.project, link.issueIid)
    }
  }
  return new Map([...wanted].map(([project, iids]) => [project, [...iids]]))
}

/** GitLab answers at most this many iids per work items connection. */
export const WORK_ITEM_BATCH = 100

export type WorkItemBatch = { alias: string; project: string; iids: number[] }

/** One alias per project and per 100 iids (`p0`, `p1`, …), so the whole hierarchy comes in one GraphQL query. */
export function workItemBatches(wanted: Map<string, number[]>): WorkItemBatch[] {
  return [...wanted]
    .flatMap(([project, iids]) =>
      Array.from({ length: Math.ceil(iids.length / WORK_ITEM_BATCH) }, (_, index) => ({
        project,
        iids: iids.slice(index * WORK_ITEM_BATCH, (index + 1) * WORK_ITEM_BATCH)
      }))
    )
    .map((batch, index) => ({ alias: `p${index}`, ...batch }))
}
