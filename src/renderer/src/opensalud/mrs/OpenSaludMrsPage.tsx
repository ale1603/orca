import { useState } from 'react'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import GitLabItemDialog from '@/components/gitlab-item-dialog/GitLabItemDialog'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { getTaskPageRepoSourceContext } from '@/lib/work-items/task-repo-source-context'
import { useAppStore } from '@/store/index'
import type { GitLabWorkItem } from '../../../../shared/gitlab/gitlab-types'
import { reviewable } from '../../../../shared/opensalud/mrs/mrs-rules'
import { forReview, mine } from '../../../../shared/opensalud/mrs/review-rules'
import type { ReviewMr } from '../../../../shared/opensalud/mrs/review-types'
import { LoadPrompt } from '../LoadPrompt'
import { SECTION_GUTTER, SectionShell, Skeleton } from '../SectionShell'
import { openUrl } from '../pruebas/open-url'
import { CodeReviewView } from './CodeReviewView'
import { MyMrsView } from './MyMrsView'
import { launchReview } from './review-launch'
import { mrKeyOf, useMrEdit } from './use-mr-edit'
import { useMrs } from './use-mrs'
import { useReviewBoard } from './use-review-board'

type Mode = 'mine' | 'review'

export default function OpenSaludMrsPage(): React.JSX.Element {
  const t = useTranslate()
  const repos = useAppStore((s) => s.repos)
  const [mode, setMode] = useState<Mode>('mine')
  const board = useReviewBoard()
  const { me, tasks, errors, truncated } = board.data
  const byUrl = useMrs(tasks)
  const edit = useMrEdit()
  const [open, setOpen] = useState<GitLabWorkItem | null>(null)
  // Key of the MR whose review is being launched: a second click must not create a second worktree.
  const [launching, setLaunching] = useState<string | null>(null)
  const repoOf = (item: GitLabWorkItem): (typeof repos)[number] | undefined =>
    repos.find((repo) => repo.id === item.repoId)
  const openRepo = open ? repoOf(open) : undefined
  const views = mode === 'mine' ? mine(tasks, me.username) : forReview(tasks, me.username)
  // Nothing was ever read: only the error is shown, not an empty list that reads as "no MRs".
  const failedFirstLoad = board.error !== null && tasks.length === 0

  // The native dialog (Approve, Files, merge) when Orca knows the repo; the browser otherwise.
  const openMr = (mr: ReviewMr): void => {
    const item = byUrl.get(mr.url)
    if (item) {
      setOpen(item)
    } else {
      openUrl(mr.url)
    }
  }
  const reviewItem = (mr: ReviewMr): GitLabWorkItem | undefined => {
    const item = byUrl.get(mr.url)
    return item && reviewable(item) ? item : undefined
  }
  const startReview = (mr: ReviewMr): void => {
    const item = reviewItem(mr)
    const repo = item ? repoOf(item) : undefined
    if (!item || !repo || launching) {
      return
    }
    setLaunching(mrKeyOf(mr))
    void launchReview(item, repo).finally(() => setLaunching(null))
  }

  return (
    <SectionShell
      sectionId="mrs"
      title="MRs"
      count={views.reduce((n, view) => n + view.mrs.length, 0)}
      updatedAt={board.updatedAt}
      loading={board.loading}
      onReload={board.reload}
      toolbar={
        <div className="flex items-center">
          <Tabs
            value={mode}
            onValueChange={(value) => setMode(value === 'review' ? 'review' : 'mine')}
          >
            <TabsList>
              <TabsTrigger value="mine">
                {t('auto.opensalud.mrs.OpenSaludMrsPage.e4a808d2cd', 'My MRs')}
              </TabsTrigger>
              <TabsTrigger value="review">
                {t('auto.opensalud.mrs.OpenSaludMrsPage.966687fb82', 'Code review')}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      }
      notice={
        board.error || truncated || errors.length > 0 ? (
          <>
            {board.error ? (
              <div role="alert" className="rounded-md border border-destructive/40 p-3 text-xs">
                <p className="font-medium">
                  {t(
                    'auto.opensalud.mrs.OpenSaludMrsPage.d513266b62',
                    'Could not load the merge requests'
                  )}
                </p>
                <p className="whitespace-pre-wrap break-words text-muted-foreground">
                  {board.error}
                </p>
              </div>
            ) : null}
            {truncated ? (
              <p className="text-xs text-muted-foreground">
                {t(
                  'auto.opensalud.mrs.OpenSaludMrsPage.0d37edf8a9',
                  'The list may be incomplete: a query hit its page limit'
                )}
              </p>
            ) : null}
            {errors.map((item) => (
              <p
                key={`${item.task}:${item.error}`}
                role="alert"
                className="text-xs text-destructive"
              >
                {item.task}: {item.error}
              </p>
            ))}
          </>
        ) : null
      }
    >
      <div
        className={cn(
          'scrollbar-sleek flex min-h-0 flex-1 flex-col gap-5 overflow-auto py-3',
          SECTION_GUTTER
        )}
      >
        {board.idle ? (
          <LoadPrompt onLoad={board.reload} />
        ) : board.pending ? (
          <Skeleton />
        ) : failedFirstLoad ? null : mode === 'mine' ? (
          <MyMrsView views={views} edit={edit} onOpen={openMr} />
        ) : (
          <CodeReviewView
            views={views}
            me={me.username}
            edit={edit}
            launching={launching}
            canReview={(mr) => reviewItem(mr) !== undefined}
            onOpen={openMr}
            onReview={startReview}
          />
        )}
      </div>
      <GitLabItemDialog
        item={open}
        repoPath={openRepo?.path ?? null}
        repoId={open?.repoId ?? null}
        sourceContext={
          open ? getTaskPageRepoSourceContext(openRepo, 'gitlab', open.projectRef) : null
        }
        onClose={() => setOpen(null)}
      />
    </SectionShell>
  )
}
