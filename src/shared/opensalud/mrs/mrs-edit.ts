// Draft, assignee and reviewer changes of a merge request. GitLab's REST update has no `draft` field: Draft is a title prefix.
import { asRecord } from '../json-read'
import { parseDetailRef } from '../tareas/tareas-parse'
import type { ReviewerMode } from './mrs-types'

// GitLab 18 reads only Draft in these three spellings; WIP stopped counting a few versions ago.
const DRAFT_PREFIX = /^\s*(?:\[draft\]|\(draft\)|draft:)\s*/i

export const isDraftTitle = (title: string): boolean => DRAFT_PREFIX.test(title)

/** The title with Draft on or off. Already in the wanted state, or nothing left once stripped: unchanged. */
export function withDraft(title: string, draft: boolean): string {
  if (draft) {
    return isDraftTitle(title) ? title : `Draft: ${title}`.trimEnd()
  }
  // GitLab strips every leading prefix ("Draft: [Draft] x" is one draft), so the title must lose them all.
  let stripped = title
  while (DRAFT_PREFIX.test(stripped)) {
    stripped = stripped.replace(DRAFT_PREFIX, '')
  }
  return stripped === '' ? title : stripped
}

/**
 * The assignees to ask for after adding or removing me: the others are never touched and I go last, so a GitLab
 * that keeps a single assignee (Community) keeps the one who was already there.
 */
export function nextAssigneeIds(current: number[], meId: number, assigned: boolean): number[] {
  const others = current.filter((id) => id !== meId)
  return assigned ? [...others, meId] : others
}

export type AssignmentOutcome = 'ok' | 'lost-others' | 'not-applied'

/** What GitLab really did, from the assignees it answered with: someone else dropped, or my change not applied. */
export function assignmentOutcome(
  before: number[],
  meId: number,
  assigned: boolean,
  after: number[]
): AssignmentOutcome {
  if (before.some((id) => id !== meId && !after.includes(id))) {
    return 'lost-others'
  }
  return after.includes(meId) === assigned ? 'ok' : 'not-applied'
}

function flag(value: unknown): boolean {
  if (typeof value !== 'boolean') {
    throw new Error('Invalid flag')
  }
  return value
}

export function parseDraftInput(
  value: unknown,
  host: string
): { projectPath: string; iid: number; draft: boolean } {
  const ref = parseDetailRef(value, host)
  return { ...ref, draft: flag(asRecord(value).draft) }
}

export function parseAssignInput(
  value: unknown,
  host: string
): { projectPath: string; iid: number; assigned: boolean } {
  const ref = parseDetailRef(value, host)
  return { ...ref, assigned: flag(asRecord(value).assigned) }
}

export function parseReviewerInput(
  value: unknown,
  host: string
): { projectPath: string; iid: number; mode: ReviewerMode } {
  const ref = parseDetailRef(value, host)
  const mode = asRecord(value).mode
  if (mode !== 'assign' && mode !== 'take' && mode !== 'release') {
    throw new Error('Invalid reviewer action')
  }
  return { ...ref, mode }
}

/** GitLab answers with the MR as it is now: its reviewers must be exactly the ones asked for (none, for a release). */
export const reviewerApplied = (wanted: number[], after: number[]): boolean =>
  wanted.join(',') === after.join(',')
