import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'

/** The box under a diff line (or at the top of the review): text, then it goes to the review as a draft. */
export function ReviewComposer({
  initial = '',
  submitLabel,
  busy,
  onSubmit,
  onCancel
}: {
  initial?: string
  submitLabel: string
  busy: boolean
  onSubmit: (text: string) => void | Promise<unknown>
  onCancel: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [text, setText] = useState(initial)
  const field = useRef<HTMLTextAreaElement>(null)
  const canSubmit = !busy && text.trim() !== ''

  useEffect(() => {
    field.current?.focus()
  }, [])

  return (
    <div className="flex flex-col gap-2 p-2">
      <Textarea
        ref={field}
        rows={3}
        value={text}
        maxLength={10000}
        placeholder={t('auto.opensalud.review.ReviewComposer.6ede6343ea', 'Write a comment')}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && canSubmit) {
            void onSubmit(text)
          }
        }}
      />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" disabled={busy} onClick={onCancel}>
          {t('auto.opensalud.review.ReviewComposer.3e636dd14f', 'Cancel')}
        </Button>
        <Button size="sm" disabled={!canSubmit} onClick={() => void onSubmit(text)}>
          {submitLabel}
        </Button>
      </div>
    </div>
  )
}
