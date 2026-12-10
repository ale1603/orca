import { toDraft } from '../../../shared/opensalud/review/review-map'
import { toGitLabPosition } from '../../../shared/opensalud/review/review-rules'
import type { DraftNote, NewDraftPosition } from '../../../shared/opensalud/review/review-types'
import type { ActionResult } from '../../../shared/opensalud/pipelines/pipelines-types'
import { glabAttempt, glabGetAll, glabSend } from '../glab-api'

type Ref = { projectPath: string; iid: number }

const draftsPath = (ref: Ref): string =>
  `projects/${encodeURIComponent(ref.projectPath)}/merge_requests/${ref.iid}/draft_notes`

/** The signed-in user's own drafts of this MR (GitLab never lists anyone else's). */
export async function listDrafts(host: string, ref: Ref): Promise<DraftNote[]> {
  const { rows } = await glabGetAll(host, draftsPath(ref))
  return rows.flatMap((row) => {
    const draft = toDraft(row)
    return draft ? [draft] : []
  })
}

export const createDraft = (
  host: string,
  input: Ref & { note: string; position: NewDraftPosition | null }
): Promise<ActionResult> =>
  glabAttempt(() =>
    glabSend(host, 'POST', draftsPath(input), {
      note: input.note,
      ...(input.position ? { position: toGitLabPosition(input.position) } : {})
    })
  )

export const updateDraft = (
  host: string,
  input: Ref & { draftId: number; note: string }
): Promise<ActionResult> =>
  glabAttempt(() =>
    glabSend(host, 'PUT', `${draftsPath(input)}/${input.draftId}`, { note: input.note })
  )

export const deleteDraft = (
  host: string,
  input: Ref & { draftId: number }
): Promise<ActionResult> =>
  glabAttempt(() => glabSend(host, 'DELETE', `${draftsPath(input)}/${input.draftId}`))

/** Publishes every draft of the review at once: from then on the others see (and are notified of) them. */
export const publishDrafts = (host: string, ref: Ref): Promise<ActionResult> =>
  glabAttempt(() => glabSend(host, 'POST', `${draftsPath(ref)}/bulk_publish`))
