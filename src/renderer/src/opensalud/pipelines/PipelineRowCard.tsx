import { useState } from 'react'
import { ChevronDown, ChevronRight, ExternalLink, RotateCcw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import {
  canCancelPipeline,
  canRetryPipeline,
  gateSteps,
  toneOfPipelineStatus
} from '../../../../shared/opensalud/pipelines/pipelines-rules'
import type {
  PipelineAction,
  PipelineRow
} from '../../../../shared/opensalud/pipelines/pipelines-types'
import { relativeTime } from '../../../../shared/opensalud/relative-time'
import { openUrl } from '../pruebas/open-url'
import { TONE_CLASSES } from '../tone-classes'
import { useConfirmedAction } from '../use-confirmed-action'
import { useNow } from '../use-now'
import { GateStepper } from './GateStepper'
import { PipelineJobs } from './PipelineJobs'
import { usePipelineJobs } from './use-pipelines'

/** One pipeline: a line with its gates that opens into its jobs. */
export function PipelineRowCard({
  projectId,
  pipeline,
  gateNames,
  version,
  onChanged
}: {
  projectId: number
  pipeline: PipelineRow
  /** The flow's job names in press order, from the configuration. */
  gateNames: string[]
  /** Bumped by the page on every refresh, so an open jobs panel is read again too. */
  version: number
  onChanged: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const now = useNow(30_000)
  const [open, setOpen] = useState(false)
  // Once opened, the jobs stay in memory (same key as the panel's hook) so the gates keep showing when it closes.
  const [opened, setOpened] = useState(false)
  const [jobsVersion, setJobsVersion] = useState(0)
  const jobs = usePipelineJobs(opened ? projectId : null, pipeline.id, version + jobsVersion)
  const steps = gateSteps(jobs.data.length > 0 ? jobs.data : (pipeline.knownJobs ?? []), gateNames)
  const { ask, dialog } = useConfirmedAction()
  const tone = TONE_CLASSES[toneOfPipelineStatus(pipeline.status)]
  const Chevron = open ? ChevronDown : ChevronRight
  const title = pipeline.mr ? `!${pipeline.mr.iid} ${pipeline.mr.title}` : pipeline.ref

  const act = (kind: PipelineAction): void =>
    ask({
      title:
        kind === 'retry'
          ? t(
              'auto.opensalud.pipelines.PipelineRowCard.4dfc688123',
              'Retry the failed jobs of this pipeline?'
            )
          : t('auto.opensalud.pipelines.PipelineRowCard.5d6e96d4bb', 'Cancel this pipeline?'),
      description: `#${pipeline.id} · ${title}`,
      success:
        kind === 'retry'
          ? t('auto.opensalud.pipelines.PipelineRowCard.8b21299143', 'Pipeline retried')
          : t('auto.opensalud.pipelines.PipelineRowCard.39492566d3', 'Pipeline canceled'),
      run: () =>
        window.api.opensalud.pipelines.actPipeline({ projectId, pipelineId: pipeline.id, kind }),
      onDone: () => {
        setJobsVersion((value) => value + 1)
        onChanged()
      }
    })

  return (
    <div className={`flex flex-col gap-2 border-l-2 pl-3 ${tone.rail}`}>
      <div className="flex items-center gap-2 text-xs">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-2 text-left hover:underline"
          aria-expanded={open}
          onClick={() => {
            setOpen((value) => !value)
            setOpened(true)
          }}
        >
          <Chevron className="size-3.5 shrink-0" />
          <span className={`shrink-0 font-medium ${tone.text}`}>{pipeline.status}</span>
          <span className="shrink-0">#{pipeline.id}</span>
          <span className="min-w-0 truncate">{title}</span>
          <span className="shrink-0 font-mono text-muted-foreground">
            {pipeline.sha.slice(0, 8)}
          </span>
          <span className="shrink-0 text-muted-foreground">{pipeline.source}</span>
          <span className="shrink-0 text-muted-foreground">
            {relativeTime(pipeline.createdAt, locale, now)}
          </span>
        </button>
        {canRetryPipeline(pipeline.status) ? (
          <Button
            variant="ghost"
            size="xs"
            aria-label={t('auto.opensalud.pipelines.PipelineRowCard.c83dfd5182', 'Retry failed')}
            onClick={() => act('retry')}
          >
            <RotateCcw />
          </Button>
        ) : null}
        {canCancelPipeline(pipeline.status) ? (
          <Button
            variant="ghost"
            size="xs"
            aria-label={t('auto.opensalud.pipelines.PipelineRowCard.1177a06696', 'Cancel pipeline')}
            onClick={() => act('cancel')}
          >
            <X />
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="xs"
          aria-label={t('auto.opensalud.pipelines.PipelineRowCard.d0e1793977', 'Open in browser')}
          onClick={() => openUrl(pipeline.url)}
        >
          <ExternalLink />
        </Button>
      </div>
      <GateStepper steps={steps} />
      {open ? (
        <PipelineJobs
          projectId={projectId}
          pipelineId={pipeline.id}
          version={version + jobsVersion}
          gateNames={gateNames}
          onChanged={onChanged}
        />
      ) : null}
      {dialog}
    </div>
  )
}
