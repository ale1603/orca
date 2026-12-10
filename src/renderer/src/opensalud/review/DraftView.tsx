import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import CommentMarkdown from '@/components/comment-markdown/CommentMarkdown'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { DraftNote } from '../../../../shared/opensalud/review/review-types'
import { TONE_CLASSES } from '../tone-classes'
import { ReviewComposer } from './ReviewComposer'

const MARKDOWN_CLASS =
  'min-w-0 max-w-full overflow-hidden break-words text-[13px] leading-relaxed [&_a]:break-all [&_code]:break-words [&_pre]:max-w-full'

/** One draft comment of mine: private until the review is published; editable and removable until then. */
export function DraftView({
  draft,
  outdated,
  busy,
  showPlace,
  onSave,
  onDelete
}: {
  draft: DraftNote
  outdated: boolean
  busy: boolean
  /** Name the file and line: used where the draft is not shown under its own line. */
  showPlace: boolean
  /** Resolves true when GitLab took the change: the editor stays open (with the text) when it did not. */
  onSave: (text: string) => Promise<boolean>
  onDelete: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [editing, setEditing] = useState(false)
  const at = draft.position
  const place = at ? `${at.newPath}:${at.newLine ?? at.oldLine ?? ''}` : ''

  return (
    <div
      className={`m-2 rounded-md border bg-background ${TONE_CLASSES.attention.rail} border-l-2`}
    >
      <div className="flex items-center gap-2 px-2 pt-1.5 text-[11px] text-muted-foreground">
        <span className={`rounded-full border px-2 ${TONE_CLASSES.attention.pill}`}>
          {t('auto.opensalud.review.DraftView.ff89568b92', 'Draft')}
        </span>
        {outdated ? (
          <span>{t('auto.opensalud.review.DraftView.7d8ef2943d', 'Outdated')}</span>
        ) : null}
        {showPlace && place ? <span className="min-w-0 truncate font-mono">{place}</span> : null}
        <span className="ml-auto flex gap-1">
          <Button
            variant="ghost"
            size="xs"
            aria-label={t('auto.opensalud.review.DraftView.229870c530', 'Edit')}
            disabled={busy}
            onClick={() => setEditing(true)}
          >
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="xs"
            aria-label={t('auto.opensalud.review.DraftView.8efc5e4d92', 'Delete')}
            disabled={busy}
            onClick={onDelete}
          >
            <Trash2 />
          </Button>
        </span>
      </div>
      {editing ? (
        <ReviewComposer
          initial={draft.note}
          submitLabel={t('auto.opensalud.review.DraftView.ee7f49ac0e', 'Save')}
          busy={busy}
          onSubmit={async (text) => {
            if (await onSave(text)) {
              setEditing(false)
            }
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <div className="px-2 pb-2 pt-1">
          <CommentMarkdown content={draft.note} variant="document" className={MARKDOWN_CLASS} />
        </div>
      )}
    </div>
  )
}
