import { useState } from 'react'
import { Bot } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTranslate } from '@/i18n/use-translate'
import { reviewState } from '../../../../shared/opensalud/mrs/review-rules'
import type {
  ReviewMr,
  ReviewState,
  ReviewView
} from '../../../../shared/opensalud/mrs/review-types'
import type { Tone } from '../../../../shared/opensalud/opensalud-tone'
import { ReviewMrRow } from './ReviewMrRow'
import { ReviewTaskGroup } from './ReviewTaskGroup'
import { mrKeyOf, type MrEdit } from './use-mr-edit'

type Filter = 'all' | 'unassigned' | 'mine' | 'approved-by-me'
const FILTERS: Filter[] = ['all', 'unassigned', 'mine', 'approved-by-me']

const TONE: Record<ReviewState, Tone> = {
  unassigned: 'attention',
  reviewing: 'progress',
  'reviewing-me': 'progress',
  approved: 'success',
  'approved-by-me': 'success'
}

/** Other people's MRs by task, with who is reviewing each; the Approve itself is the native one, in the MR dialog. */
export function CodeReviewView({
  views,
  me,
  edit,
  launching,
  canReview,
  onOpen,
  onReview
}: {
  views: ReviewView[]
  me: string
  edit: MrEdit
  launching: string | null
  canReview: (mr: ReviewMr) => boolean
  onOpen: (mr: ReviewMr) => void
  onReview: (mr: ReviewMr) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [filter, setFilter] = useState<Filter>('all')
  // The MR and reviewer the take button is armed on: a second click confirms replacing that reviewer.
  const [armed, setArmed] = useState<string | null>(null)
  const label: Record<ReviewState, string> = {
    unassigned: t('auto.opensalud.mrs.CodeReviewView.b193d8711c', 'No reviewer'),
    reviewing: t('auto.opensalud.mrs.CodeReviewView.b37de0a1bf', 'In review'),
    'reviewing-me': t('auto.opensalud.mrs.CodeReviewView.cfddc69f8c', 'You are reviewing'),
    approved: t('auto.opensalud.mrs.CodeReviewView.1905dc48ca', 'Approved'),
    'approved-by-me': t('auto.opensalud.mrs.CodeReviewView.e3eb366fcf', 'Approved by you')
  }
  const keep = (mr: ReviewMr): boolean => {
    const state = reviewState(mr, me)
    return (
      filter === 'all' ||
      (filter === 'unassigned' && state === 'unassigned') ||
      (filter === 'mine' && mr.reviewer === me && state !== 'approved-by-me') ||
      (filter === 'approved-by-me' && state === 'approved-by-me')
    )
  }
  // Same order as «My MRs»: the board already comes epic-newest-first with each task's MRs newest first.
  const shown = views
    .map((view) => ({ ...view, mrs: view.mrs.filter(keep) }))
    .filter((view) => view.mrs.length > 0)

  return (
    <div className="flex flex-col gap-3">
      <Tabs
        value={filter}
        onValueChange={(value) => setFilter(FILTERS.find((item) => item === value) ?? 'all')}
      >
        <TabsList>
          <TabsTrigger value="all">
            {t('auto.opensalud.mrs.CodeReviewView.9b4d5280d9', 'All')}
          </TabsTrigger>
          <TabsTrigger value="unassigned">
            {t('auto.opensalud.mrs.CodeReviewView.b193d8711c', 'No reviewer')}
          </TabsTrigger>
          <TabsTrigger value="mine">
            {t('auto.opensalud.mrs.CodeReviewView.f553070e74', 'Mine to review')}
          </TabsTrigger>
          <TabsTrigger value="approved-by-me">
            {t('auto.opensalud.mrs.CodeReviewView.d407b2b1b7', 'Approved by me')}
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {shown.length === 0 ? (
        <p className="p-3 text-sm text-muted-foreground">
          {t('auto.opensalud.mrs.CodeReviewView.975842a278', 'No merge requests to review')}
        </p>
      ) : null}
      {shown.map((view) => (
        <ReviewTaskGroup key={view.task.key} view={view}>
          {view.mrs.map((mr) => {
            const state = reviewState(mr, me)
            const key = mrKeyOf(mr)
            const busy = edit.busy === key
            // Includes the reviewer: if it changes between the two clicks the button disarms.
            const armKey = `${key}:${mr.reviewer ?? ''}`
            return (
              <ReviewMrRow
                key={key}
                mr={mr}
                chip={{ text: label[state], tone: TONE[state] }}
                onOpen={() => onOpen(mr)}
              >
                {canReview(mr) ? (
                  <Button
                    variant="ghost"
                    size="xs"
                    aria-label={t('auto.opensalud.mrs.CodeReviewView.1d80587f8c', 'Review with AI')}
                    className="-my-1 shrink-0"
                    disabled={launching !== null}
                    onClick={() => onReview(mr)}
                  >
                    <Bot className={launching === key ? 'size-3.5 animate-pulse' : 'size-3.5'} />
                  </Button>
                ) : null}
                {state === 'unassigned' ? (
                  <Button
                    size="xs"
                    disabled={busy}
                    onClick={() => void edit.setReviewer(mr, 'assign')}
                  >
                    {t('auto.opensalud.mrs.CodeReviewView.844e25cff3', 'Review it myself')}
                  </Button>
                ) : null}
                {state === 'reviewing-me' ? (
                  <Button
                    variant="ghost"
                    size="xs"
                    disabled={busy}
                    onClick={() => void edit.setReviewer(mr, 'release')}
                  >
                    {t('auto.opensalud.mrs.CodeReviewView.1a66aacb13', 'Release')}
                  </Button>
                ) : null}
                {state === 'reviewing' ? (
                  <Button
                    variant={armed === armKey ? 'destructive' : 'ghost'}
                    size="xs"
                    disabled={busy}
                    onClick={() => {
                      if (armed === armKey) {
                        setArmed(null)
                        void edit.setReviewer(mr, 'take')
                      } else {
                        setArmed(armKey)
                      }
                    }}
                  >
                    {armed === armKey
                      ? `${t('auto.opensalud.mrs.CodeReviewView.fbcf407ae2', 'Confirm: take from')} ${mr.reviewer ?? ''}`
                      : t('auto.opensalud.mrs.CodeReviewView.f832152302', 'Take')}
                  </Button>
                ) : null}
              </ReviewMrRow>
            )
          })}
        </ReviewTaskGroup>
      ))}
    </div>
  )
}
