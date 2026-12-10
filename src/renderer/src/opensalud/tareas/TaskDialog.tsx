import { useEffect, useState } from 'react'
import { ExternalLink, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import CommentMarkdown from '@/components/comment-markdown/CommentMarkdown'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import type { ItemLocator } from '../../../../shared/opensalud/tareas/tareas-types'
import { openUrl } from '../pruebas/open-url'
import { useIssueDetail } from './use-tareas'

const MARKDOWN_CLASS =
  'min-w-0 max-w-full overflow-hidden break-words text-[13px] leading-relaxed [&_a]:break-all [&_code]:break-words [&_pre]:max-w-full'

const keyOf = (at: ItemLocator | null): string | null =>
  at ? `${at.host}|${at.projectPath}|${at.iid}` : null

/** An issue (or epic) of any project: description, people's comments and a box to answer, read through glab. */
export function TaskDialog({
  at,
  url,
  onClose
}: {
  at: ItemLocator | null
  /** The issue's own address, so there is a way out to GitLab even when the issue could not be read. */
  url: string
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { data: detail, error, loading, idle, reload, patch } = useIssueDetail(at)
  // An issue never read is asked for once when it opens; one already in memory is shown as it was until ↻.
  useEffect(() => {
    if (idle) {
      reload()
    }
  }, [idle, reload])
  const key = keyOf(at)
  // The draft and the sending flag belong to one issue: they follow the key, never leak into the next one opened.
  const [draftOf, setDraftOf] = useState<{ key: string | null; text: string }>({
    key: null,
    text: ''
  })
  const [sendingKey, setSendingKey] = useState<string | null>(null)
  const draft = draftOf.key === key ? draftOf.text : ''
  const sending = sendingKey !== null && sendingKey === key

  const stateText = (state: string): string =>
    state === 'opened'
      ? t('auto.opensalud.tareas.TaskDialog.10577dea33', 'Open')
      : state === 'closed'
        ? t('auto.opensalud.tareas.TaskDialog.a28888b2ff', 'Closed')
        : state

  const send = async (): Promise<void> => {
    if (!at || key === null || sending || draft.trim() === '') {
      return
    }
    setSendingKey(key)
    try {
      const result = await window.api.opensalud.tareas.comment({ ...at, body: draft })
      if (result.ok) {
        toast.success(t('auto.opensalud.tareas.TaskDialog.5432c21d2b', 'Comment sent'))
        // Only the issue that was answered is cleared: the user may already be typing on another one.
        setDraftOf((current) => (current.key === key ? { key, text: '' } : current))
        const { note } = result
        // GitLab already holds the note: show what it returned instead of re-reading the thread.
        if (note) {
          patch((current) => (current ? { ...current, notes: [...current.notes, note] } : current))
        } else {
          reload()
        }
      } else {
        toast.error(result.message)
      }
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : String(failure))
    } finally {
      setSendingKey((current) => (current === key ? null : current))
    }
  }

  return (
    <Dialog open={at !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{detail?.title || (at ? `#${at.iid}` : '')}</DialogTitle>
          <DialogDescription>
            {at ? `${at.projectPath} #${at.iid}` : ''}
            {detail ? ` · ${stateText(detail.state)}` : ''}
            {detail?.author ? ` · ${detail.author}` : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-sleek flex max-h-[60vh] flex-col gap-4 overflow-auto">
          {error ? (
            <p role="alert" className="whitespace-pre-wrap break-words text-xs text-destructive">
              {t('auto.opensalud.tareas.TaskDialog.040f663c31', 'Could not read the issue')}:{' '}
              {error}
            </p>
          ) : loading && !detail ? (
            <div className="h-9 animate-pulse rounded-md bg-muted" />
          ) : detail ? (
            <>
              {detail.labels.length > 0 || detail.assignees.length > 0 ? (
                <p className="text-xs text-muted-foreground">
                  {[...detail.labels, ...detail.assignees.map((name) => `@${name}`)].join(' · ')}
                </p>
              ) : null}
              {detail.description ? (
                <CommentMarkdown
                  content={detail.description}
                  variant="document"
                  className={MARKDOWN_CLASS}
                />
              ) : (
                <p className="text-xs text-muted-foreground">
                  {t('auto.opensalud.tareas.TaskDialog.e79123b5ac', 'No description')}
                </p>
              )}
              <div className="flex flex-col gap-3 border-t pt-3">
                {detail.notes.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t('auto.opensalud.tareas.TaskDialog.b789aff8ed', 'No comments yet')}
                  </p>
                ) : (
                  detail.notes.map((note) => (
                    <div key={note.id} className="flex flex-col gap-1">
                      <p className="text-xs font-medium">{note.author}</p>
                      <CommentMarkdown
                        content={note.body}
                        variant="document"
                        className={MARKDOWN_CLASS}
                      />
                    </div>
                  ))
                )}
              </div>
            </>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Textarea
            rows={3}
            value={draft}
            maxLength={10000}
            disabled={!detail}
            placeholder={t('auto.opensalud.tareas.TaskDialog.ef93715253', 'Write a comment')}
            onChange={(event) => setDraftOf({ key, text: event.target.value })}
          />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="xs" onClick={() => openUrl(detail?.url || url)}>
                <ExternalLink />
                {t('auto.opensalud.tareas.TaskDialog.941148e4bd', 'Open in browser')}
              </Button>
              <Button
                variant="ghost"
                size="xs"
                aria-label={t('auto.opensalud.tareas.TaskDialog.5a9720ada5', 'Refresh')}
                disabled={at === null || loading}
                onClick={reload}
              >
                <RefreshCw className={loading ? 'animate-spin' : undefined} />
              </Button>
            </div>
            <Button
              size="sm"
              disabled={!detail || sending || draft.trim() === ''}
              onClick={() => void send()}
            >
              {t('auto.opensalud.tareas.TaskDialog.6ac2e58b5c', 'Comment')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
