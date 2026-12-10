import { useState } from 'react'
import { ChevronDown, ChevronRight, MessageSquare } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import type { GitLabMRFile } from '../../../../shared/gitlab/gitlab-types'
import { commentTarget } from '../../../../shared/opensalud/review/review-diff'
import { isOutdated, type PlacedDrafts } from '../../../../shared/opensalud/review/review-rules'
import type { DiffLine, DraftNote } from '../../../../shared/opensalud/review/review-types'
import { DraftView } from './DraftView'
import { ReviewComposer } from './ReviewComposer'

const ROW_TONE: Record<DiffLine['kind'], string> = {
  add: 'bg-emerald-500/10',
  del: 'bg-rose-500/10',
  context: '',
  hunk: 'bg-muted/60 text-muted-foreground',
  meta: 'text-muted-foreground'
}
const MARKER: Record<DiffLine['kind'], string> = {
  add: '+',
  del: '-',
  context: ' ',
  hunk: '',
  meta: ''
}

type Props = {
  file: GitLabMRFile
  lines: DiffLine[]
  placed: PlacedDrafts
  headSha: string
  /** Whether line numbers can be clicked: comments need the configured GitLab host. */
  commentable: boolean
  /** The line of this file with an open composer, if any. */
  composerIndex: number | null
  busy: boolean
  onComment: (index: number) => void
  onSubmit: (index: number, text: string) => void
  onCancel: () => void
  onSaveDraft: (draft: DraftNote, text: string) => Promise<boolean>
  onDeleteDraft: (draft: DraftNote) => void
}

/** One file of the MR: its diff with numbered lines; a click on the numbers opens a comment box under the line. */
export function ReviewFile(props: Props): React.JSX.Element {
  const { file, lines, placed, headSha, commentable, composerIndex, busy } = props
  const t = useTranslate()
  // Every file starts folded: big MRs are too long to read open. Comment boxes only open in files already unfolded.
  const [shown, setShown] = useState(false)
  const draftCount = placed.count(file.path)
  const Chevron = shown ? ChevronDown : ChevronRight

  return (
    <div className="rounded-md border border-border/50 bg-muted/10">
      <button
        type="button"
        className="flex w-full items-center gap-2 border-b border-border/40 px-3 py-2 text-left"
        aria-expanded={shown}
        onClick={() => setShown(!shown)}
      >
        <Chevron className="size-3.5 shrink-0" />
        <span className="min-w-0 flex-1 break-all font-mono text-xs" title={file.path}>
          {file.path.split('/').pop()}
        </span>
        {draftCount > 0 ? (
          <span className="flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
            <MessageSquare className="size-3" />
            {draftCount}
          </span>
        ) : null}
        <span className="shrink-0 text-[11px]">
          <span className="text-emerald-600">+{file.additions}</span>{' '}
          <span className="text-rose-600">-{file.deletions}</span>
        </span>
      </button>
      {shown && lines.length === 0 ? (
        <p className="px-3 py-3 text-xs text-muted-foreground">
          {t('auto.opensalud.review.ReviewFile.4b8abeb5d0', 'Diff content unavailable.')}
        </p>
      ) : null}
      {shown
        ? lines.map((line, index) => {
            const target = commentable ? commentTarget(line) : null
            const drafts = placed.at(file.path, index)
            return (
              <div key={`${file.path}:${index}`}>
                <div
                  className={`group grid grid-cols-[6.5rem_minmax(0,1fr)] font-mono text-[11px] leading-5 ${ROW_TONE[line.kind]}`}
                >
                  {target ? (
                    <button
                      type="button"
                      className="flex select-none justify-end gap-2 px-2 text-muted-foreground hover:bg-accent hover:text-foreground"
                      aria-label={`${t('auto.opensalud.review.ReviewFile.28e7ac696d', 'Comment on this line')} ${line.newLine ?? line.oldLine}`}
                      onClick={() => props.onComment(index)}
                    >
                      <span className="w-8 text-right">{line.oldLine ?? ''}</span>
                      <span className="w-8 text-right">{line.newLine ?? ''}</span>
                    </button>
                  ) : (
                    <span className="flex select-none justify-end gap-2 px-2 text-muted-foreground">
                      <span className="w-8 text-right">{line.oldLine ?? ''}</span>
                      <span className="w-8 text-right">{line.newLine ?? ''}</span>
                    </span>
                  )}
                  <span className="whitespace-pre-wrap break-all px-2">
                    {MARKER[line.kind]}
                    {line.text}
                  </span>
                </div>
                {drafts.map((draft) => (
                  <DraftView
                    key={draft.id}
                    draft={draft}
                    outdated={isOutdated(draft, headSha)}
                    busy={busy}
                    showPlace={false}
                    onSave={(text) => props.onSaveDraft(draft, text)}
                    onDelete={() => props.onDeleteDraft(draft)}
                  />
                ))}
                {composerIndex === index ? (
                  <ReviewComposer
                    submitLabel={t('auto.opensalud.review.ReviewFile.c3e7dcd97b', 'Add to review')}
                    busy={busy}
                    onSubmit={(text) => props.onSubmit(index, text)}
                    onCancel={props.onCancel}
                  />
                ) : null}
              </div>
            )
          })
        : null}
    </div>
  )
}
