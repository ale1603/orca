// Which tasks the MR views show (no network). A task is an epic and the MRs that cite it (or cite a sibling that
// does); MRs without an epic join when they cite each other. Pruebas keeps its own `buildTasks`; both share `epicRefs`.
import type { PruebasConfig } from '../opensalud-config'
import { epicRefs } from '../pruebas/pruebas-rules'
import { mrState } from '../pruebas/pruebas-state'
import type { MrState } from '../pruebas/pruebas-types'
import type { ActionResult } from '../pipelines/pipelines-types'
import type { GroupMr, GroupMrPipeline } from './group-mr-types'
import { repoOf } from './group-mrs-parse'
import type {
  MrGate,
  ReviewBoard,
  ReviewMr,
  ReviewState,
  ReviewTask,
  ReviewView
} from './review-types'
import { siblingGroups } from './sibling-groups'

const mrKey = (mr: Pick<ReviewMr, 'projectId' | 'iid'>): string => `${mr.projectId}!${mr.iid}`
const newest = (mrs: ReviewMr[]): string =>
  mrs.reduce((max, mr) => (mr.updatedAt > max ? mr.updatedAt : max), '')
const newestFirst = (mrs: ReviewMr[]): ReviewMr[] =>
  [...mrs].sort(
    (a, b) => b.updatedAt.localeCompare(a.updatedAt) || mrKey(a).localeCompare(mrKey(b))
  )

const GATE: Record<MrState, MrGate> = {
  'no-pipeline': 'sin-pipeline',
  draft: 'sin-probar',
  unknown: 'sin-probar',
  'probar-ready': 'sin-probar',
  'probar-failed': 'dev-fallo',
  deploying: 'en-dev',
  'deploy-failed': 'dev-fallo',
  'in-dev': 'en-dev',
  'validate-failed': 'dev-fallo',
  'merge-ready': 'validada'
}

/** The gate of an MR from its head pipeline: the same reading Pruebas makes of the same jobs. */
export const mrGate = (pipeline: GroupMrPipeline | null, cfg: PruebasConfig): MrGate =>
  GATE[mrState(pipeline?.jobs ?? [], cfg)]

/** A review row from the shared group list: no extra read for approvals or reviewer. */
export function toReviewMr(mr: GroupMr, cfg: PruebasConfig): ReviewMr {
  const [reviewer] = mr.reviewers
  return {
    projectId: mr.projectId,
    iid: mr.iid,
    repo: repoOf(mr.projectPath),
    title: mr.title,
    description: mr.description,
    branch: mr.sourceBranch,
    targetBranch: mr.targetBranch,
    labels: mr.labels,
    draft: mr.draft,
    url: mr.url,
    author: mr.author,
    reviewer: reviewer?.username ?? null,
    reviewerId: reviewer?.id ?? null,
    approvedBy: mr.approvedBy,
    createdAt: mr.createdAt,
    updatedAt: mr.updatedAt,
    gate: mrGate(mr.headPipeline, cfg)
  }
}

export type EpicTitle = { iid: number; title: string; url: string }

/** The epic of each MR: the smallest one it cites or, failing that, the one of a sibling (an MR it cites or that cites it). */
function epicOfEach(mrs: ReviewMr[], cfg: PruebasConfig): Map<string, number> {
  const out = new Map<string, number>()
  for (const item of mrs) {
    const [first] = epicRefs(`${item.title}\n${item.description}`, cfg)
    if (first !== undefined) {
      out.set(mrKey(item), first)
    }
  }
  for (const group of siblingGroups(mrs)) {
    const shared = group.map((item) => out.get(mrKey(item))).find((iid) => iid !== undefined)
    if (shared !== undefined) {
      group.forEach((item) => {
        if (!out.has(mrKey(item))) {
          out.set(mrKey(item), shared)
        }
      })
    }
  }
  return out
}

function looseTasks(loose: ReviewMr[]): ReviewTask[] {
  return siblingGroups(loose)
    .map((mrs): ReviewTask => {
      const sorted = [...mrs].sort((a, b) => mrKey(a).localeCompare(mrKey(b)))
      const [first] = sorted
      return sorted.length === 1
        ? {
            key: `mr:${mrKey(first)}`,
            kind: 'mr',
            ref: `${first.repo}!${first.iid}`,
            title: first.title,
            url: first.url,
            epicIid: null,
            mrs: newestFirst(sorted)
          }
        : {
            key: `group:${mrKey(first)}`,
            kind: 'group',
            ref: `${first.repo}!${first.iid}`,
            title: first.title,
            url: first.url,
            epicIid: null,
            mrs: newestFirst(sorted)
          }
    })
    .sort((a, b) => newest(b.mrs).localeCompare(newest(a.mrs)))
}

/** Epics by number (newest first) with their MRs newest first, then the tasks of MRs without an epic by latest update. */
export function groupMrs(
  input: { mrs: ReviewMr[]; epics: EpicTitle[] },
  cfg: PruebasConfig
): ReviewTask[] {
  const titles = new Map(input.epics.map((epic) => [epic.iid, epic]))
  const epicOf = epicOfEach(input.mrs, cfg)
  const byEpic = new Map<number, ReviewMr[]>()
  const loose: ReviewMr[] = []
  for (const item of input.mrs) {
    const iid = epicOf.get(mrKey(item))
    if (iid === undefined) {
      loose.push(item)
    } else {
      byEpic.set(iid, [...(byEpic.get(iid) ?? []), item])
    }
  }
  const epics = [...byEpic]
    .sort(([a], [b]) => b - a)
    .map(([iid, mrs]): ReviewTask => {
      const found = titles.get(iid)
      return {
        key: `epic:${iid}`,
        kind: 'epic',
        ref: `#${iid}`,
        title: found?.title ?? `Epic #${iid}`,
        url: found?.url ?? '',
        epicIid: iid,
        mrs: newestFirst(mrs)
      }
    })
  return [...epics, ...looseTasks(loose)]
}

const view = (task: ReviewTask, mrs: ReviewMr[]): ReviewView[] =>
  mrs.length === 0 ? [] : [{ task, mrs, hidden: task.mrs.length - mrs.length }]

/** My MRs, task by task; `hidden` counts the task's MRs that belong to someone else. */
export const mine = (tasks: ReviewTask[], me: string): ReviewView[] =>
  tasks.flatMap((task) =>
    view(
      task,
      task.mrs.filter((item) => item.author === me)
    )
  )

/** Other people's MRs that are ready for review; my own and the drafts count as hidden. */
export const forReview = (tasks: ReviewTask[], me: string): ReviewView[] =>
  tasks.flatMap((task) =>
    view(
      task,
      task.mrs.filter((item) => item.author !== me && !item.draft)
    )
  )

/** The board with one MR replaced by what GitLab now says about it; untouched when the MR is not on the board. */
export const replaceMr = (board: ReviewBoard, fresh: ReviewMr): ReviewBoard => ({
  ...board,
  tasks: board.tasks.map((task) => ({
    ...task,
    mrs: task.mrs.map((item) => (mrKey(item) === mrKey(fresh) ? fresh : item))
  }))
})

export function reviewState(item: ReviewMr, me: string): ReviewState {
  if (item.approvedBy.includes(me)) {
    return 'approved-by-me'
  }
  if (item.approvedBy.length > 0) {
    return 'approved'
  }
  if (item.reviewer === null) {
    return 'unassigned'
  }
  return item.reviewer === me ? 'reviewing-me' : 'reviewing'
}

/** The bot raises `pending check` only when every open MR of the task is approved, drafts included in the total. */
export const taskProgress = (task: ReviewTask): { approved: number; total: number } => ({
  approved: task.mrs.filter((item) => item.approvedBy.length > 0).length,
  total: task.mrs.length
})

/** The reviewers to ask for: me alone. Another reviewer is only replaced on purpose (`take`). */
export function reviewerChange(
  item: Pick<ReviewMr, 'reviewer'>,
  me: { id: number; username: string },
  take: boolean
): { ok: true; reviewerIds: number[] } | { ok: false; reason: 'taken'; by: string } {
  if (item.reviewer !== null && item.reviewer !== me.username && !take) {
    return { ok: false, reason: 'taken', by: item.reviewer }
  }
  return { ok: true, reviewerIds: [me.id] }
}

/** What a batch of changes did: how many went through, how many failed and the first refusal. */
export function summarizeBatch(results: ActionResult[]): {
  done: number
  failed: number
  message: string | null
} {
  const failures = results.filter((result): result is { ok: false; message: string } => !result.ok)
  return {
    done: results.length - failures.length,
    failed: failures.length,
    message: failures[0]?.message ?? null
  }
}
