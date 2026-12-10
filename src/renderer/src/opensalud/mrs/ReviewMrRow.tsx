import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { Tone } from '../../../../shared/opensalud/opensalud-tone'
import type { MrGate, ReviewMr } from '../../../../shared/opensalud/mrs/review-types'
import { openUrl } from '../pruebas/open-url'
import { TONE_CLASSES } from '../tone-classes'

const GATE_TONE: Record<MrGate, Tone> = {
  'sin-probar': 'neutral',
  'en-dev': 'progress',
  'dev-fallo': 'danger',
  validada: 'success',
  'sin-pipeline': 'neutral'
}

/** One MR line: title (opens the MR), who reviews it, a state chip, its gate in the flow and the buttons the view passes in. */
export function ReviewMrRow({
  mr,
  chip,
  onOpen,
  children
}: {
  mr: ReviewMr
  chip?: { text: string; tone: Tone }
  onOpen: () => void
  children?: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const gateText: Record<MrGate, string> = {
    'sin-probar': t('auto.opensalud.mrs.ReviewMrRow.0c35a79da2', 'Test not pressed'),
    'en-dev': t('auto.opensalud.mrs.ReviewMrRow.0495eb4b8f', 'On dev'),
    'dev-fallo': t('auto.opensalud.mrs.ReviewMrRow.314f8bf847', 'Dev failed'),
    validada: t('auto.opensalud.mrs.ReviewMrRow.b8bbf210d9', 'Validated'),
    'sin-pipeline': t('auto.opensalud.mrs.ReviewMrRow.9ae33286ad', 'No pipeline')
  }
  return (
    <div className="flex flex-col gap-1 border-l pl-3">
      <div className="flex items-center gap-2 text-xs">
        <button
          type="button"
          className="min-w-0 flex-1 truncate text-left hover:underline"
          onClick={onOpen}
        >
          {mr.title}
        </button>
        {chip ? (
          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 ${TONE_CLASSES[chip.tone].pill}`}
          >
            {chip.text}
          </span>
        ) : null}
        <span
          className={`shrink-0 rounded-full border px-2 py-0.5 ${TONE_CLASSES[GATE_TONE[mr.gate]].pill}`}
        >
          {gateText[mr.gate]}
        </span>
        {children}
        <Button
          variant="ghost"
          size="xs"
          aria-label={t('auto.opensalud.mrs.ReviewMrRow.a528ce83b3', 'Open in browser')}
          className="-my-1 shrink-0"
          onClick={() => openUrl(mr.url)}
        >
          <ExternalLink className="size-3.5" />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span>
          {mr.repo} !{mr.iid}
        </span>
        <span>{mr.author}</span>
        {mr.reviewer ? (
          <span>
            {t('auto.opensalud.mrs.ReviewMrRow.ce4ce7ba70', 'Reviewer')}: {mr.reviewer}
          </span>
        ) : null}
        {mr.approvedBy.length > 0 ? (
          <span>
            {t('auto.opensalud.mrs.ReviewMrRow.3b2aa06aca', 'Approved by')}{' '}
            {mr.approvedBy.join(', ')}
          </span>
        ) : null}
      </div>
    </div>
  )
}
