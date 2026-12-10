import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { ReviewMr, ReviewView } from '../../../../shared/opensalud/mrs/review-types'
import { ReviewMrRow } from './ReviewMrRow'
import { ReviewTaskGroup } from './ReviewTaskGroup'
import { mrKeyOf, type MrEdit } from './use-mr-edit'

/** My MRs by task: «ready» is the signal that someone should review them. */
export function MyMrsView({
  views,
  edit,
  onOpen
}: {
  views: ReviewView[]
  edit: MrEdit
  onOpen: (mr: ReviewMr) => void
}): React.JSX.Element {
  const t = useTranslate()
  if (views.length === 0) {
    return (
      <p className="p-3 text-sm text-muted-foreground">
        {t('auto.opensalud.mrs.MyMrsView.47d8d5ba4c', 'You have no open merge requests')}
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      {views.map((view) => {
        const drafts = view.mrs.filter((mr) => mr.draft)
        return (
          <ReviewTaskGroup
            key={view.task.key}
            view={view}
            headerAction={
              drafts.length > 1 ? (
                <Button
                  size="xs"
                  disabled={edit.busy === view.task.key}
                  onClick={() => void edit.markAllReady(view.task.key, drafts)}
                >
                  {t('auto.opensalud.mrs.MyMrsView.f73f12acb8', 'Mark all ready')} ({drafts.length})
                </Button>
              ) : undefined
            }
          >
            {view.mrs.map((mr) => (
              <ReviewMrRow
                key={mrKeyOf(mr)}
                mr={mr}
                chip={
                  mr.draft
                    ? {
                        text: t('auto.opensalud.mrs.MyMrsView.c7146bb1d4', 'Draft'),
                        tone: 'neutral'
                      }
                    : {
                        text: t('auto.opensalud.mrs.MyMrsView.2b09506569', 'Ready for review'),
                        tone: 'progress'
                      }
                }
                onOpen={() => onOpen(mr)}
              >
                <Button
                  variant={mr.draft ? 'default' : 'ghost'}
                  size="xs"
                  disabled={edit.busy === mrKeyOf(mr) || edit.busy === view.task.key}
                  onClick={() => void edit.setDraft(mr, !mr.draft)}
                >
                  {mr.draft
                    ? t('auto.opensalud.mrs.MyMrsView.add5d73497', 'Mark ready')
                    : t('auto.opensalud.mrs.MyMrsView.69bc6c11bd', 'Back to draft')}
                </Button>
              </ReviewMrRow>
            ))}
          </ReviewTaskGroup>
        )
      })}
    </div>
  )
}
