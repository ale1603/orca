import { useState } from 'react'
import { ExternalLink, Play, RotateCcw, ScrollText, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useTranslate } from '@/i18n/use-translate'
import {
  canCancelJob,
  canPlayJob,
  canRetryJob,
  groupByStage,
  hasTrace,
  isWaiting,
  toneOfJob
} from '../../../../shared/opensalud/pipelines/pipelines-rules'
import type { JobAction, PipelineJob } from '../../../../shared/opensalud/pipelines/pipelines-types'
import { openUrl } from '../pruebas/open-url'
import { TONE_CLASSES } from '../tone-classes'
import { useConfirmedAction } from '../use-confirmed-action'
import { JobTraceDialog } from './JobTraceDialog'
import { usePipelineJobs } from './use-pipelines'

const NO_GATES: string[] = []

/** One job: tone, name, state and the actions GitLab allows for that state. */
function JobRow({
  job,
  onAct,
  onTrace
}: {
  job: PipelineJob
  onAct: (job: PipelineJob, kind: JobAction) => void
  onTrace: (job: PipelineJob) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className={`size-2 shrink-0 rounded-full ${TONE_CLASSES[toneOfJob(job)].dot}`} />
      <span className="min-w-0 flex-1 truncate">{job.name}</span>
      <span className="shrink-0 text-muted-foreground">
        {isWaiting(job.status)
          ? t('auto.opensalud.pipelines.PipelineJobs.3d05f4c3d3', 'Waiting')
          : job.status}
      </span>
      {canPlayJob(job.status) ? (
        <Button
          variant="ghost"
          size="xs"
          aria-label={t('auto.opensalud.pipelines.PipelineJobs.c22edd1077', 'Play')}
          onClick={() => onAct(job, 'play')}
        >
          <Play />
        </Button>
      ) : null}
      {canRetryJob(job.status) ? (
        <Button
          variant="ghost"
          size="xs"
          aria-label={t('auto.opensalud.pipelines.PipelineJobs.3e2561b8ee', 'Retry')}
          onClick={() => onAct(job, 'retry')}
        >
          <RotateCcw />
        </Button>
      ) : null}
      {canCancelJob(job.status) ? (
        <Button
          variant="ghost"
          size="xs"
          aria-label={t('auto.opensalud.pipelines.PipelineJobs.49dd750b69', 'Cancel')}
          onClick={() => onAct(job, 'cancel')}
        >
          <X />
        </Button>
      ) : null}
      {hasTrace(job.status) ? (
        <Button
          variant="ghost"
          size="xs"
          aria-label={t('auto.opensalud.pipelines.PipelineJobs.c12f629f9b', 'Trace')}
          onClick={() => onTrace(job)}
        >
          <ScrollText />
        </Button>
      ) : null}
      <Button
        variant="ghost"
        size="xs"
        aria-label={t('auto.opensalud.pipelines.PipelineJobs.91184c5a61', 'Open in browser')}
        disabled={!job.url}
        onClick={() => openUrl(job.url ?? '')}
      >
        <ExternalLink />
      </Button>
    </div>
  )
}

/** The jobs of one pipeline: the flow's gates first, then every other stage folded, with the actions GitLab allows. */
export function PipelineJobs({
  projectId,
  pipelineId,
  onChanged,
  version = 0,
  gateNames = NO_GATES
}: {
  projectId: number
  pipelineId: number
  onChanged: () => void
  /** Bumped by the parent to ask for the jobs again. */
  version?: number
  /** The flow's job names in press order; shown first, outside their stages. */
  gateNames?: string[]
}): React.JSX.Element {
  const t = useTranslate()
  const { data: jobs, error, loading, reload } = usePipelineJobs(projectId, pipelineId, version)
  const [traceOf, setTraceOf] = useState<PipelineJob | null>(null)
  const { ask, dialog } = useConfirmedAction()
  const latest = groupByStage(jobs).flatMap((group) => group.jobs)
  const gates = gateNames.flatMap((name) => latest.filter((job) => job.name === name))
  const stages = groupByStage(jobs.filter((job) => !gateNames.includes(job.name)))

  const confirmCopy = (kind: JobAction): { title: string; success: string } =>
    kind === 'play'
      ? {
          title: t('auto.opensalud.pipelines.PipelineJobs.3ef12f15d8', 'Run this job?'),
          success: t('auto.opensalud.pipelines.PipelineJobs.3998b43172', 'Job started')
        }
      : kind === 'retry'
        ? {
            title: t('auto.opensalud.pipelines.PipelineJobs.ee27cd9d36', 'Retry this job?'),
            success: t('auto.opensalud.pipelines.PipelineJobs.db4f34c473', 'Job retried')
          }
        : {
            title: t('auto.opensalud.pipelines.PipelineJobs.8a80771cd6', 'Cancel this job?'),
            success: t('auto.opensalud.pipelines.PipelineJobs.a65873127c', 'Job canceled')
          }

  const act = (job: PipelineJob, kind: JobAction): void => {
    const { title, success } = confirmCopy(kind)
    ask({
      title,
      description: `${job.name} · ${job.stage}. ${t('auto.opensalud.pipelines.PipelineJobs.30e8af5505', 'It runs with your GitLab permissions.')}`,
      success,
      run: () => window.api.opensalud.pipelines.act({ projectId, jobId: job.id, kind }),
      onDone: () => {
        reload()
        onChanged()
      }
    })
  }

  if (error) {
    return (
      <p role="alert" className="whitespace-pre-wrap break-words text-xs text-destructive">
        {t('auto.opensalud.pipelines.PipelineJobs.c4a991333f', 'Could not read the jobs')}: {error}
      </p>
    )
  }
  if (loading && jobs.length === 0) {
    return <div className="h-6 animate-pulse rounded-md bg-muted" />
  }
  if (jobs.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        {t('auto.opensalud.pipelines.PipelineJobs.a5f50150eb', 'No jobs')}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {gates.length > 0 ? (
        <div className="flex flex-col gap-1">
          <h3 className="text-[11px] font-medium uppercase text-muted-foreground">
            {t('auto.opensalud.pipelines.PipelineJobs.54013ecab6', 'Gates')}
          </h3>
          {gates.map((job) => (
            <JobRow key={job.id} job={job} onAct={act} onTrace={setTraceOf} />
          ))}
        </div>
      ) : null}
      {stages.map(({ stage, jobs: stageJobs }) => (
        // A stage with a blocking failure opens by itself: that is what the user came to see.
        <Collapsible key={stage} defaultOpen={stageJobs.some((job) => toneOfJob(job) === 'danger')}>
          <CollapsibleTrigger variant="summary">
            <span className="flex items-center gap-2">
              <span className="text-[11px] font-medium uppercase">{stage}</span>
              <span className="flex items-center gap-1">
                {stageJobs.map((job) => (
                  <span
                    key={job.id}
                    className={`size-1.5 rounded-full ${TONE_CLASSES[toneOfJob(job)].dot}`}
                  />
                ))}
              </span>
              <span className="text-[11px] tabular-nums">{stageJobs.length}</span>
            </span>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="flex flex-col gap-1 pt-1">
              {stageJobs.map((job) => (
                <JobRow key={job.id} job={job} onAct={act} onTrace={setTraceOf} />
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>
      ))}
      <JobTraceDialog projectId={projectId} job={traceOf} onClose={() => setTraceOf(null)} />
      {dialog}
    </div>
  )
}
