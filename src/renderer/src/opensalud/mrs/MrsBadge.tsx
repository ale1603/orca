import { forReview } from '../../../../shared/opensalud/mrs/review-rules'
import { TONE_CLASSES } from '../tone-classes'
import { useReviewBoard } from './use-review-board'

/** Sidebar counter: the MRs I am the reviewer of and have not approved, from the last time the MRs page was loaded. */
export function MrsBadge(): React.JSX.Element | null {
  const { data } = useReviewBoard()
  const me = data.me.username
  // The same MRs the list shows: not my own and not drafts.
  const count =
    me === ''
      ? 0
      : forReview(data.tasks, me)
          .flatMap((view) => view.mrs)
          .filter((mr) => mr.reviewer === me && !mr.approvedBy.includes(me)).length
  return count > 0 ? (
    <span
      className={`min-w-4 rounded-full border px-1 text-center text-[10px] font-semibold leading-4 ${TONE_CLASSES.attention.pill}`}
    >
      {count}
    </span>
  ) : null
}
