import {
  CircleCheck,
  CircleDashed,
  CirclePlay,
  CircleX,
  Loader,
  MoreHorizontal
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { PruebasConfig } from '../../../../shared/opensalud/opensalud-config'
import { toneOfState } from '../../../../shared/opensalud/opensalud-tone'
import type {
  DecoratedJob,
  MrDetail,
  PruebasMr
} from '../../../../shared/opensalud/pruebas/pruebas-types'
import { TONE_CLASSES } from '../tone-classes'
import { openUrl } from './open-url'
import type { PruebasText } from './use-pruebas-text'

function StepIcon({ status }: { status: string | undefined }): React.JSX.Element {
  const className = 'size-3.5 shrink-0'
  if (status === 'success') {
    return <CircleCheck className={`${className} text-status-success`} />
  }
  if (status === 'failed') {
    return <CircleX className={`${className} text-destructive`} />
  }
  if (status === 'running' || status === 'pending' || status === 'preparing') {
    return <Loader className={`${className} animate-spin text-callout-note`} />
  }
  if (status === 'manual') {
    return <CirclePlay className={`${className} text-status-warning-text`} />
  }
  return <CircleDashed className={`${className} text-muted-foreground/60`} />
}

/** Several jobs can deploy (one per country): show the one that matters most, failed first. */
function deployJob(jobs: DecoratedJob[], cfg: PruebasConfig): DecoratedJob | undefined {
  const all = jobs.filter((job) => cfg.mrJobs.deploy.includes(job.name))
  return (
    all.find((job) => job.status === 'failed') ??
    all.find((job) => ['running', 'pending', 'preparing'].includes(job.status)) ??
    all.find((job) => job.status === 'success') ??
    all[0]
  )
}

/** The three steps of an MR's pipeline (test, deploy to dev, validate), one icon each; job names go in the tooltip. */
function Stepper({ jobs, cfg }: { jobs: DecoratedJob[]; cfg: PruebasConfig }): React.JSX.Element {
  const t = useTranslate()
  const steps = [
    {
      job: jobs.find((j) => j.name === cfg.mrJobs.probar),
      label: t('auto.opensalud.pruebas.PruebasMrRow.b241f28f12', 'Test')
    },
    {
      job: deployJob(jobs, cfg),
      label: t('auto.opensalud.pruebas.PruebasMrRow.9ec94e1fe4', 'Dev')
    },
    {
      job: jobs.find((j) => j.name === cfg.mrJobs.validar),
      label: t('auto.opensalud.pruebas.PruebasMrRow.e5b6a89747', 'Validate')
    }
  ]
  return (
    <span className="inline-flex items-center gap-3">
      {steps.map((step) => (
        <span
          key={step.label}
          className="inline-flex items-center gap-1"
          title={step.job ? `${step.job.name}: ${step.job.status}` : step.label}
        >
          <StepIcon status={step.job?.status} />
          {step.label}
        </span>
      ))}
    </span>
  )
}

/** One entry of an MR's own menu: what can be run on it and where to see it. */
export type MrMenuItem = { key: string; label: string; disabled: boolean; onSelect: () => void }

type Props = {
  mr: PruebasMr
  detail: MrDetail | undefined
  text: PruebasText
  cfg: PruebasConfig
  menu: MrMenuItem[]
}

export function PruebasMrRow({ mr, detail, text, cfg, menu }: Props): React.JSX.Element {
  const t = useTranslate()
  const conflict = detail?.mergeStatus === 'conflict' || detail?.mergeStatus === 'need_rebase'
  const outsideFlow = detail?.jobs.filter((job) => !job.flow && job.status === 'failed') ?? []
  return (
    <div className="flex flex-col gap-1 border-l pl-3">
      <div className="flex items-baseline gap-3 text-xs">
        <button
          type="button"
          className="min-w-0 flex-1 truncate text-left hover:underline"
          onClick={() => openUrl(mr.url)}
        >
          {mr.title}
        </button>
        {detail ? (
          <span className={`shrink-0 font-medium ${TONE_CLASSES[toneOfState(detail.state)].text}`}>
            {text.state(detail.state)}
          </span>
        ) : null}
        {menu.length > 0 ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="xs"
                aria-label={t('auto.opensalud.pruebas.PruebasMrRow.592fcb5c8c', 'More actions')}
                className="-my-1 shrink-0"
              >
                <MoreHorizontal className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {menu.map((item) => (
                <DropdownMenuItem key={item.key} disabled={item.disabled} onSelect={item.onSelect}>
                  {item.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span>
          {mr.repo} !{mr.iid}
        </span>
        {detail?.draft || mr.draft ? (
          <span>{t('auto.opensalud.pruebas.PruebasMrRow.30b90a15ac', 'Draft')}</span>
        ) : null}
        {conflict ? (
          <span className="text-destructive">
            {t('auto.opensalud.pruebas.PruebasMrRow.6bcbf8bdd5', 'Conflict')}
          </span>
        ) : null}
        {detail ? <Stepper jobs={detail.jobs} cfg={cfg} /> : null}
      </div>
      {detail?.error ? (
        <p role="alert" className="text-xs text-destructive">
          {detail.error}
        </p>
      ) : null}
      {outsideFlow.length > 0 ? (
        <p className="text-[11px] text-destructive">
          {t('auto.opensalud.pruebas.PruebasMrRow.1df28dacbb', 'Outside the flow')}:{' '}
          {outsideFlow.map((job) => job.name).join(', ')}
        </p>
      ) : null}
    </div>
  )
}
