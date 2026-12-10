import type { MrLocator } from '../../../../shared/opensalud/mrs/mrs-types'
import type { DraftNote } from '../../../../shared/opensalud/review/review-types'
import { useRemote, type Remote } from '../use-remote'

const NO_DRAFTS: DraftNote[] = []

/** My draft comments of one MR; the key names the MR, so another MR's drafts are never shown. */
export function useDrafts(at: MrLocator | null): Remote<DraftNote[]> {
  const key = at ? `review:drafts|${at.host}|${at.projectPath}|${at.iid}` : null
  return useRemote(key, NO_DRAFTS, () =>
    at ? window.api.opensalud.review.drafts(at) : Promise.resolve(NO_DRAFTS)
  )
}
