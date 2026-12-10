import {
  assignmentOutcome,
  isDraftTitle,
  nextAssigneeIds,
  reviewerApplied,
  withDraft
} from '../../../shared/opensalud/mrs/mrs-edit'
import type { MrEditState, ReviewerMode } from '../../../shared/opensalud/mrs/mrs-types'
import { reviewerChange } from '../../../shared/opensalud/mrs/review-rules'
import type { PruebasConfig } from '../../../shared/opensalud/opensalud-config'
import type { ActionResult } from '../../../shared/opensalud/pipelines/pipelines-types'
import { asRecord } from '../../../shared/opensalud/json-read'
import { bool, glabAttempt, glabGet, glabSend, glabUser, jsonList, num, str } from '../glab-api'
import { peekGroupMrs } from './group-mrs'

type Ref = { projectPath: string; iid: number }

const mrPath = (ref: Ref): string =>
  `projects/${encodeURIComponent(ref.projectPath)}/merge_requests/${ref.iid}`

/** The MR and I as GitLab has them right now; the buttons always act on what is there, never on a stale copy. */
async function read(
  host: string,
  ref: Ref
): Promise<{ title: string; draft: boolean; assignees: number[]; meId: number }> {
  const [mr, me] = await Promise.all([glabGet(host, mrPath(ref)), glabUser(host)])
  const data = asRecord(mr)
  const title = str(data.title)
  return {
    title,
    draft: bool(data.draft) || isDraftTitle(title),
    assignees: jsonList(data.assignees).map((user) => num(user.id)),
    meId: me.id
  }
}

/** Draft and assignment for the dialog: from the shared list when it is in memory, otherwise one read of the MR. */
export async function loadMrState(
  host: string,
  ref: Ref,
  flow: PruebasConfig | null
): Promise<MrEditState> {
  const me = await glabUser(host)
  const known = flow
    ? peekGroupMrs(host, flow.group, flow.targetBranch)?.find(
        (mr) => mr.projectPath === ref.projectPath && mr.iid === ref.iid
      )
    : undefined
  if (known) {
    return { draft: known.draft, assignedToMe: known.assignees.includes(me.username) }
  }
  const current = await read(host, ref)
  return { draft: current.draft, assignedToMe: current.assignees.includes(current.meId) }
}

export const setDraft = (host: string, input: Ref & { draft: boolean }): Promise<ActionResult> =>
  glabAttempt(async () => {
    const { title, draft } = await read(host, input)
    if (title.trim() === '') {
      throw new Error('The merge request has no title to change')
    }
    if (draft === input.draft) {
      return
    }
    const next = withDraft(title, input.draft)
    if (next === title) {
      throw new Error('The title cannot be changed to switch the draft state')
    }
    const updated = await glabSend(host, 'PUT', mrPath(input), { title: next })
    // A success toast must mean GitLab agrees: it answers with the MR as it is now.
    if (bool(asRecord(updated).draft) !== input.draft) {
      throw new Error('GitLab did not change the draft state')
    }
  })

const SINGLE_ASSIGNEE =
  'GitLab keeps a single assignee on this merge request: ask the current assignee to step down first'

const assigneeIds = (mr: unknown): number[] =>
  jsonList(asRecord(mr).assignees).map((user) => num(user.id))

export const setAssigned = (
  host: string,
  input: Ref & { assigned: boolean }
): Promise<ActionResult> =>
  glabAttempt(async () => {
    const { assignees, meId } = await read(host, input)
    if (!meId) {
      throw new Error('GitLab did not say who you are')
    }
    const updated = await glabSend(host, 'PUT', mrPath(input), {
      assignee_ids: nextAssigneeIds(assignees, meId, input.assigned)
    })
    const outcome = assignmentOutcome(assignees, meId, input.assigned, assigneeIds(updated))
    if (outcome === 'lost-others') {
      // Another assignee was replaced (a single-assignee GitLab): put things back as they were.
      await glabSend(host, 'PUT', mrPath(input), { assignee_ids: assignees })
    }
    if (outcome !== 'ok') {
      throw new Error(SINGLE_ASSIGNEE)
    }
  })

/**
 * Sets or clears the reviewer. GitLab Community keeps one reviewer: `assign` refuses to replace someone else,
 * `take` replaces them on purpose, `release` only lets go of my own review.
 */
export const setReviewer = (
  host: string,
  input: Ref & { mode: ReviewerMode }
): Promise<ActionResult> =>
  glabAttempt(async () => {
    const [mr, me] = await Promise.all([glabGet(host, mrPath(input)), glabUser(host)])
    const [current] = jsonList(asRecord(mr).reviewers)
    const reviewer = current ? str(current.username) : null
    let reviewerIds: number[] = []
    if (input.mode === 'release') {
      if (reviewer !== me.username) {
        throw new Error('You are not the reviewer of this merge request')
      }
    } else {
      const change = reviewerChange({ reviewer }, me, input.mode === 'take')
      if (!change.ok) {
        throw new Error(`${change.by} is already reviewing this merge request`)
      }
      reviewerIds = change.reviewerIds
    }
    // GitLab documents `0` as «no reviewers»; an empty array may be dropped from the request.
    const updated = await glabSend(host, 'PUT', mrPath(input), {
      reviewer_ids: reviewerIds.length > 0 ? reviewerIds : [0]
    })
    // A success toast must mean GitLab agrees.
    const after = jsonList(asRecord(updated).reviewers).map((user) => num(user.id))
    if (!reviewerApplied(reviewerIds, after)) {
      throw new Error('GitLab did not apply the reviewer change')
    }
  })
