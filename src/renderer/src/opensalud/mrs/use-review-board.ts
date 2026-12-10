import type { ReviewBoard } from '../../../../shared/opensalud/mrs/review-types'
import { useRemote, type Remote } from '../use-remote'

export const REVIEW_BOARD_KEY = 'opensalud:mrs:board'
const EMPTY: ReviewBoard = {
  me: { id: 0, username: '' },
  tasks: [],
  truncated: false,
  errors: []
}

/** The open MRs grouped by task. Read only when `reload` asks; the page and the sidebar badge share what was read. */
export function useReviewBoard(): Remote<ReviewBoard> {
  return useRemote(REVIEW_BOARD_KEY, EMPTY, () => window.api.opensalud.mrs.board(), true)
}
