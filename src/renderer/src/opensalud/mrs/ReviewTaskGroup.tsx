import { useTranslate } from '@/i18n/use-translate'
import { taskProgress } from '../../../../shared/opensalud/mrs/review-rules'
import type { ReviewView } from '../../../../shared/opensalud/mrs/review-types'
import { openItemUrl } from '../issue-viewer'
import { TONE_CLASSES } from '../tone-classes'

/** One task (an epic and its MRs) as a card: title, how many MRs are approved, the rows and what the view leaves out. */
export function ReviewTaskGroup({
  view,
  headerAction,
  children
}: {
  view: ReviewView
  headerAction?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const { task, hidden } = view
  const { approved, total } = taskProgress(task)
  return (
    <section className="flex flex-col gap-2 rounded-lg border p-3">
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {task.kind === 'epic' && task.url ? (
            <button
              type="button"
              className="line-clamp-2 text-left text-sm font-medium hover:underline"
              onClick={() => openItemUrl(task.url)}
            >
              {task.title}
            </button>
          ) : (
            <span className="line-clamp-2 text-sm font-medium">{task.title}</span>
          )}
          <p className="text-xs text-muted-foreground">{task.ref}</p>
        </div>
        <span
          className={`shrink-0 rounded-full border px-2 py-0.5 text-xs ${approved === total ? TONE_CLASSES.success.pill : TONE_CLASSES.neutral.pill}`}
        >
          {approved}/{total} {t('auto.opensalud.mrs.ReviewTaskGroup.1af1654d7a', 'approved')}
        </span>
        {headerAction}
      </div>
      <div className="flex flex-col gap-3">{children}</div>
      {hidden > 0 ? (
        <p className="text-xs text-muted-foreground">
          +{hidden} {t('auto.opensalud.mrs.ReviewTaskGroup.9b06d60c59', 'more in this task')}
        </p>
      ) : null}
    </section>
  )
}
