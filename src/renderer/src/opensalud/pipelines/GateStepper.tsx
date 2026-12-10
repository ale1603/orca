import { useTranslate } from '@/i18n/use-translate'
import { isWaiting, type GateStep } from '../../../../shared/opensalud/pipelines/pipelines-rules'
import { TONE_CLASSES } from '../tone-classes'

/** The delivery-flow gates of a pipeline in press order (probar · deploy · validar, or publish), each with its tone. */
export function GateStepper({ steps }: { steps: GateStep[] }): React.JSX.Element | null {
  const t = useTranslate()
  if (steps.length === 0) {
    return null
  }
  return (
    <ol
      aria-label={t('auto.opensalud.pipelines.GateStepper.bd68076a90', 'Gates')}
      className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]"
    >
      {steps.map((step) => (
        <li key={step.name} className="flex items-center gap-1">
          <span className={`size-1.5 shrink-0 rounded-full ${TONE_CLASSES[step.tone].dot}`} />
          <span className="text-muted-foreground">{step.name}</span>
          <span className={TONE_CLASSES[step.tone].text}>
            {isWaiting(step.status)
              ? t('auto.opensalud.pipelines.GateStepper.bf8eea2b6f', 'Waiting')
              : step.status}
          </span>
        </li>
      ))}
    </ol>
  )
}
