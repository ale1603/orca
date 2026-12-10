// Which tasks exist (no network). They mirror the delivery flow bot on purpose: when the bot changes a job
// name or the enabled projects, the user's PruebasConfig changes, not this code.
import type { PruebasConfig } from '../opensalud-config'
import { mrLocator } from '../mrs/mrs-rules'
import { siblingGroups } from '../mrs/sibling-groups'
import type { ChildRef, MrRef, PruebasMr, PruebasTask, RawIssue, RawMr } from './pruebas-types'

/* ---------- which tasks exist ---------- */

const EPIC_SHORT = /(?:^|[^A-Za-z0-9_.-])(?:[A-Za-z0-9_.-]+[/])*epics#([0-9]+)/g
const ISSUE_REF = /(?:^|[^A-Za-z0-9_])(?:Refs|Closes|Fixes|Resolves|Related to)[ ]+#([0-9]+)/i
const BRANCH_ISSUE = /^(?:features?|feat|bugfix|hotfix|fix)[/]([0-9]+)(?:-|$)/i

/** Epics a text cites: `epics#N` or the epic's issue URL in the configured group. */
export function epicRefs(text: string, cfg: PruebasConfig): number[] {
  const found = new Set<number>()
  for (const match of text.matchAll(EPIC_SHORT)) {
    found.add(Number(match[1]))
  }
  const marker = `/${cfg.group}/epics/-/issues/`
  let from = 0
  for (;;) {
    const at = text.indexOf(marker, from)
    if (at === -1) {
      break
    }
    const digits = /^[0-9]+/.exec(text.slice(at + marker.length))
    if (digits) {
      found.add(Number(digits[0]))
    }
    from = at + marker.length
  }
  return [...found].sort((a, b) => a - b)
}

/** The local issue an MR works on: the description wins, the branch number is only a hint. */
export function mrIssueNumber(mr: { description: string; branch: string }): number | null {
  const ref = ISSUE_REF.exec(mr.description)
  if (ref) {
    return Number(ref[1])
  }
  const branch = BRANCH_ISSUE.exec(mr.branch)
  return branch ? Number(branch[1]) : null
}

export const isHotfix = (mr: { branch: string; labels: string[] }, cfg: PruebasConfig): boolean =>
  mr.branch.startsWith(cfg.hotfixBranchPrefix) || mr.labels.includes(cfg.noDevLabel)

/** Every label that puts a task on the board, in display priority: the cycle, then ready to merge, then in pruebas. */
export const boardLabels = (cfg: PruebasConfig): string[] => [
  ...new Set(
    [...cfg.cycleLabels, cfg.labels.listaParaMergear, cfg.labels.enPruebas].filter(
      (label): label is string => label !== null
    )
  )
]

export const cycleLabel = (labels: string[], cfg: PruebasConfig): string | null =>
  boardLabels(cfg).find((label) => labels.includes(label)) ?? null

const mrKey = (mr: MrRef): string => `${mr.projectId}!${mr.iid}`
const mrView = (mr: RawMr): PruebasMr => ({
  projectId: mr.projectId,
  iid: mr.iid,
  repo: mr.repo,
  title: mr.title,
  url: mr.url,
  branch: mr.branch,
  draft: mr.draft,
  labels: mr.labels
})

/**
 * The cards: `issues` carry a board label (epics and local issues of the flow projects), `mrs` are open MRs to
 * the target branch. An MR already on an epic's or issue's card never comes back as a hotfix or loose MR.
 */
export function buildTasks(
  input: {
    issues: RawIssue[]
    mrs: RawMr[]
    /** Epic iid -> its child tasks; an MR that closes one of them belongs to the epic. */
    children?: Record<number, ChildRef[]>
  },
  cfg: PruebasConfig
): PruebasTask[] {
  const { issues, mrs, children = {} } = input
  const claimed = new Set<string>()
  const claim = (list: RawMr[]): PruebasMr[] => {
    list.forEach((mr) => claimed.add(mrKey(mr)))
    return list.map(mrView)
  }
  const tasks: PruebasTask[] = []
  const issueTask = (kind: 'epic' | 'issue', issue: RawIssue, list: RawMr[]): PruebasTask => ({
    key: `${kind}:${issue.projectId}#${issue.iid}`,
    kind,
    ref: kind === 'epic' ? `#${issue.iid}` : `${issue.repo}#${issue.iid}`,
    title: issue.title,
    url: issue.url,
    label: cycleLabel(issue.labels, cfg),
    labels: issue.labels,
    hotfix: false,
    epicIid: kind === 'epic' ? issue.iid : null,
    mrs: claim(list),
    detail: null
  })

  for (const epic of issues.filter((issue) => issue.isEpic).sort((a, b) => b.iid - a.iid)) {
    // Only the MRs that cite this epic (title or description) count; the team cites it in the description by convention.
    const cited = mrs.filter((mr) =>
      epicRefs(`${mr.title}\n${mr.description}`, cfg).includes(epic.iid)
    )
    const kids = children[epic.iid] ?? []
    const viaChild = mrs.filter((mr) => {
      const at = mrLocator(mr.url)
      const issue = mrIssueNumber(mr)
      return (
        at !== null &&
        issue !== null &&
        kids.some((kid) => kid.projectPath === at.projectPath && kid.iid === issue)
      )
    })
    const list = [...cited, ...viaChild.filter((mr) => !cited.includes(mr))]
    tasks.push(issueTask('epic', epic, list))
  }
  for (const issue of issues.filter((candidate) => !candidate.isEpic)) {
    const all = mrs.filter(
      (mr) => mr.projectId === issue.projectId && mrIssueNumber(mr) === issue.iid
    )
    const own = all.filter((mr) => !claimed.has(mrKey(mr)))
    if (all.length > 0 && own.length === 0) {
      continue // every MR of this issue is already on its epic's card
    }
    tasks.push(issueTask('issue', issue, own))
  }
  // Loose MRs (hotfix or with a cycle label); the ones that cite each other are ONE task spread over several projects.
  const loose = mrs.filter(
    (mr) => !claimed.has(mrKey(mr)) && (isHotfix(mr, cfg) || cycleLabel(mr.labels, cfg) !== null)
  )
  for (const group of siblingGroups(loose)) {
    const first = [...group].sort((a, b) => mrKey(a).localeCompare(mrKey(b)))[0]
    const labels = [...new Set(group.flatMap((mr) => mr.labels))]
    tasks.push({
      key: `${group.length === 1 ? 'mr' : 'group'}:${mrKey(first)}`,
      kind: 'mr',
      ref: `${first.repo}!${first.iid}`,
      title: first.title,
      url: first.url,
      label: cycleLabel(labels, cfg),
      labels,
      hotfix: group.some((mr) => isHotfix(mr, cfg)),
      epicIid: null,
      mrs: claim(group),
      detail: null
    })
  }
  return tasks
}

/* ---------- my tests and the pending notice ---------- */

/** The label a tester puts on a task: the configured prefix and the GitLab username (two people can share a first name). */
export const qaLabelFor = (username: string, prefix: string): string => `${prefix}${username}`

export const myTests = (tasks: PruebasTask[], username: string, prefix: string): PruebasTask[] =>
  tasks.filter((task) => task.labels.includes(qaLabelFor(username, prefix)))

/** Tasks waiting for someone to test them: the label the bot sets. */
export const pendingKeys = (tasks: PruebasTask[], cfg: PruebasConfig): string[] =>
  tasks.filter((task) => task.label === cfg.labels.pendiente).map((task) => task.key)

export const newlyPending = (prev: string[], now: string[]): string[] =>
  now.filter((key) => !prev.includes(key))
