import { useMemo, useState } from 'react'
import { LoaderCircle, MessageSquarePlus, RefreshCw, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { TabsContent } from '@/components/ui/tabs'
import { useTranslate } from '@/i18n/use-translate'
import type { GitLabItemDialogState } from '@/components/gitlab-item-dialog/use-gitlab-item-dialog-state'
import type { GitLabWorkItem } from '../../../../shared/gitlab/gitlab-types'
import { mrLocator } from '../../../../shared/opensalud/mrs/mrs-rules'
import type { ActionResult } from '../../../../shared/opensalud/pipelines/pipelines-types'
import {
  commentTarget,
  groupByFolder,
  parseUnifiedDiff
} from '../../../../shared/opensalud/review/review-diff'
import {
  isOutdated,
  placeDrafts,
  positionFor
} from '../../../../shared/opensalud/review/review-rules'
import type { DiffLine, DraftNote } from '../../../../shared/opensalud/review/review-types'
import { useOpenSaludConfig } from '../use-config'
import { useConfirmedAction } from '../use-confirmed-action'
import { DraftView } from './DraftView'
import { ReviewComposer } from './ReviewComposer'
import { ReviewFile } from './ReviewFile'
import { ReviewFolders } from './ReviewFolder'
import { useDrafts } from './use-review'

/** Whether this tab can take over from Orca's: only for a merge request whose address says which one it is. */
export const canReviewInOrca = (item: GitLabWorkItem): boolean =>
  item.type === 'mr' && mrLocator(item.url) !== null

// The line a comment box was opened on: if the diff changes underneath it, the comment must not land elsewhere.
const lineId = (line: DiffLine): string => `${line.kind}|${line.oldLine}|${line.newLine}`

type Composer =
  | { kind: 'line'; path: string; index: number; line: string }
  | { kind: 'general' }
  | null

/**
 * The Files tab of Orca's MR dialog, replaced (touch point in gitlab-files-tab.tsx): a numbered diff where a click on
 * a line opens a comment box, comments are kept as private drafts of one review, and the review is published at once.
 * One body per MR: what was typed or opened for one MR can never end up on another.
 */
export function OpenSaludFilesTab({
  item,
  state
}: {
  item: GitLabWorkItem
  state: GitLabItemDialogState
}): React.JSX.Element {
  return <FilesTabBody key={item.url} item={item} state={state} />
}

function FilesTabBody({
  item,
  state
}: {
  item: GitLabWorkItem
  state: GitLabItemDialogState
}): React.JSX.Element {
  const t = useTranslate()
  const at = mrLocator(item.url)
  const config = useOpenSaludConfig()
  // Drafts and comments only exist through the configured GitLab host; the diff itself is Orca's own and always shows.
  const commentable = at !== null && config.data?.gitlabHost === at.host
  const { details, loading, setRefreshNonce } = state
  const files = useMemo(() => details?.files ?? [], [details])
  const parsed = useMemo(
    () => files.map((file) => ({ file, lines: parseUnifiedDiff(file.diff) })),
    [files]
  )
  const tree = useMemo(
    () => groupByFolder(parsed.map((entry) => ({ ...entry, path: entry.file.path }))),
    [parsed]
  )
  const drafts = useDrafts(commentable ? at : null)
  const headSha = details?.headSha ?? ''
  const placed = useMemo(
    () =>
      placeDrafts(
        drafts.data,
        parsed.map(({ file, lines }) => ({ path: file.path, lines })),
        headSha
      ),
    [drafts.data, parsed, headSha]
  )
  const [composer, setComposer] = useState<Composer>(null)
  const [busy, setBusy] = useState(false)
  const { ask, dialog } = useConfirmedAction()
  const refs =
    details?.baseSha && details.startSha && details.headSha
      ? { baseSha: details.baseSha, startSha: details.startSha, headSha: details.headSha }
      : null

  const run = async (change: () => Promise<ActionResult>, success: string): Promise<boolean> => {
    setBusy(true)
    try {
      const result = await change()
      if (!result.ok) {
        toast.error(result.message)
        return false
      }
      toast.success(success)
      drafts.reload()
      return true
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : String(failure))
      return false
    } finally {
      setBusy(false)
    }
  }

  const addLine = async (path: string, index: number, text: string): Promise<void> => {
    const entry = parsed.find((candidate) => candidate.file.path === path)
    const line = entry?.lines[index]
    const target = line ? commentTarget(line) : null
    if (composer?.kind !== 'line' || !line || composer.line !== lineId(line)) {
      toast.error(
        t(
          'auto.opensalud.review.OpenSaludFilesTab.92732c97ed',
          'The diff changed since the comment box was opened.'
        )
      )
      setComposer(null)
      return
    }
    if (!at || !entry || !target || !refs) {
      toast.error(
        t(
          'auto.opensalud.review.OpenSaludFilesTab.f7bf9abd7d',
          'MR diff refs are unavailable for inline comments.'
        )
      )
      return
    }
    const done = await run(
      () =>
        window.api.opensalud.review.create({
          ...at,
          note: text,
          position: positionFor(entry.file, refs, target)
        }),
      t('auto.opensalud.review.OpenSaludFilesTab.fd05866375', 'Added to the review')
    )
    if (done) {
      setComposer(null)
    }
  }

  const addGeneral = async (text: string): Promise<void> => {
    if (!at) {
      return
    }
    const done = await run(
      () => window.api.opensalud.review.create({ ...at, note: text, position: null }),
      t('auto.opensalud.review.OpenSaludFilesTab.fd05866375', 'Added to the review')
    )
    if (done) {
      setComposer(null)
    }
  }

  const saveDraft = (draft: DraftNote, text: string): Promise<boolean> =>
    at
      ? run(
          () => window.api.opensalud.review.update({ ...at, draftId: draft.id, note: text }),
          t('auto.opensalud.review.OpenSaludFilesTab.07ec51c692', 'Draft updated')
        )
      : Promise.resolve(false)

  const deleteDraft = (draft: DraftNote): void => {
    if (!at) {
      return
    }
    ask({
      title: t('auto.opensalud.review.OpenSaludFilesTab.f7e3c94e58', 'Delete this draft comment?'),
      description: draft.note.slice(0, 200),
      success: t('auto.opensalud.review.OpenSaludFilesTab.f878afbf86', 'Draft deleted'),
      run: () => window.api.opensalud.review.remove({ ...at, draftId: draft.id }),
      onDone: drafts.reload
    })
  }

  // The server publishes every draft it holds, not just the ones on screen: count them again right before asking.
  const publish = async (): Promise<void> => {
    if (!at) {
      return
    }
    setBusy(true)
    let count = drafts.data.length
    try {
      count = (await window.api.opensalud.review.drafts(at)).length
    } catch {
      // The cached count is shown instead; the publish itself reports any real failure.
    } finally {
      setBusy(false)
    }
    drafts.reload()
    if (count === 0) {
      toast.error(
        t(
          'auto.opensalud.review.OpenSaludFilesTab.62a27a0430',
          'There are no draft comments to publish.'
        )
      )
      return
    }
    ask({
      title: t('auto.opensalud.review.OpenSaludFilesTab.2682f4752c', 'Publish the review?'),
      description: `${count} · ${t(
        'auto.opensalud.review.OpenSaludFilesTab.a824812d89',
        'Your draft comments become visible to everyone and notify the people on this MR.'
      )}`,
      success: t('auto.opensalud.review.OpenSaludFilesTab.5489c9d996', 'Review published'),
      run: () => window.api.opensalud.review.publish(at),
      onDone: () => {
        drafts.reload()
        // The published comments belong to the conversation: ask the dialog to read the MR again.
        setRefreshNonce((value) => value + 1)
      }
    })
  }

  return (
    <TabsContent value="files" className="mt-0 space-y-3">
      {commentable ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border/50 bg-muted/20 px-3 py-2 text-xs">
          <span className="font-medium">
            {t('auto.opensalud.review.OpenSaludFilesTab.e5a885062a', 'Pending review')}
          </span>
          <span className="text-muted-foreground">
            {drafts.data.length}{' '}
            {t('auto.opensalud.review.OpenSaludFilesTab.b0d553add0', 'draft comments')}
          </span>
          <Button
            variant="ghost"
            size="xs"
            className="ml-auto"
            aria-label={t('auto.opensalud.review.OpenSaludFilesTab.c8a11dc875', 'Refresh')}
            disabled={drafts.loading}
            onClick={drafts.reload}
          >
            <RefreshCw className={drafts.loading ? 'animate-spin' : ''} />
          </Button>
          <Button variant="outline" size="xs" onClick={() => setComposer({ kind: 'general' })}>
            <MessageSquarePlus />
            {t('auto.opensalud.review.OpenSaludFilesTab.bbaa6b019f', 'General comment')}
          </Button>
          <Button
            size="xs"
            disabled={busy || drafts.data.length === 0}
            onClick={() => void publish()}
          >
            <Send />
            {t('auto.opensalud.review.OpenSaludFilesTab.4cab7bb4c2', 'Publish review')}
          </Button>
        </div>
      ) : config.data ? (
        <p className="text-xs text-muted-foreground">
          {t(
            'auto.opensalud.review.OpenSaludFilesTab.bef106a24c',
            'Commenting needs the OpenSalud GitLab host to be set and to be the host of this merge request.'
          )}
        </p>
      ) : null}
      {drafts.error ? (
        <p role="alert" className="whitespace-pre-wrap break-words text-xs text-destructive">
          {t('auto.opensalud.review.OpenSaludFilesTab.9229e51d8d', 'Could not read the drafts')}:{' '}
          {drafts.error}
        </p>
      ) : null}
      {composer?.kind === 'general' ? (
        <div className="rounded-md border border-border/50">
          <ReviewComposer
            submitLabel={t('auto.opensalud.review.OpenSaludFilesTab.88adfa570d', 'Add to review')}
            busy={busy}
            onSubmit={(text) => void addGeneral(text)}
            onCancel={() => setComposer(null)}
          />
        </div>
      ) : null}
      {details && placed.unplaced.length > 0 ? (
        <div className="rounded-md border border-border/50 bg-muted/10">
          <p className="px-3 pt-2 text-[11px] font-medium uppercase text-muted-foreground">
            {t(
              'auto.opensalud.review.OpenSaludFilesTab.7b63d65bd8',
              'Comments without a visible line'
            )}
          </p>
          {placed.unplaced.map((draft) => (
            <DraftView
              key={draft.id}
              draft={draft}
              outdated={isOutdated(draft, headSha)}
              busy={busy}
              showPlace
              onSave={(text) => saveDraft(draft, text)}
              onDelete={() => deleteDraft(draft)}
            />
          ))}
        </div>
      ) : null}
      {loading && !details ? (
        <div className="flex items-center justify-center py-12">
          <LoaderCircle className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : parsed.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t('auto.opensalud.review.OpenSaludFilesTab.58782b4ae3', 'No changed files.')}
        </p>
      ) : (
        <ReviewFolders
          nodes={tree}
          renderFile={({ file, lines }) => (
            <ReviewFile
              file={file}
              lines={lines}
              placed={placed}
              headSha={headSha}
              commentable={commentable}
              composerIndex={
                composer?.kind === 'line' && composer.path === file.path ? composer.index : null
              }
              busy={busy}
              onComment={(index) =>
                setComposer({ kind: 'line', path: file.path, index, line: lineId(lines[index]) })
              }
              onSubmit={(index, text) => void addLine(file.path, index, text)}
              onCancel={() => setComposer(null)}
              onSaveDraft={saveDraft}
              onDeleteDraft={deleteDraft}
            />
          )}
        />
      )}
      {dialog}
    </TabsContent>
  )
}
