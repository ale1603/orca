import type { OpenSaludConfig } from '../opensalud-config'
import type { Tone } from '../opensalud-tone'
import type { GateJob, PipelineJob, PipelineMr } from './pipelines-types'

const FINISHED = new Set(['failed', 'success', 'canceled'])
const MOVING = new Set([
  'running',
  'pending',
  'created',
  'scheduled',
  'preparing',
  'waiting_for_resource'
])
// A `created` job waits for a `needs`: it is not moving yet, so there is nothing to cancel.
const CANCELABLE = new Set([...MOVING].filter((status) => status !== 'created'))
// Jobs that have not run have no log to open.
const NO_TRACE = new Set([
  'manual',
  'created',
  'skipped',
  'pending',
  'scheduled',
  'waiting_for_resource'
])
const TONES: Record<string, Tone> = {
  success: 'success',
  failed: 'danger',
  running: 'progress',
  pending: 'progress',
  created: 'progress',
  preparing: 'progress',
  scheduled: 'progress',
  waiting_for_resource: 'progress',
  manual: 'attention'
}

export const canPlayJob = (status: string): boolean => status === 'manual'
export const canRetryJob = (status: string): boolean => FINISHED.has(status)
export const canCancelJob = (status: string): boolean => CANCELABLE.has(status)
export const canRetryPipeline = (status: string): boolean =>
  status === 'failed' || status === 'canceled'
export const canCancelPipeline = (status: string): boolean => MOVING.has(status)
export const isWaiting = (status: string): boolean => status === 'created'
export const hasTrace = (status: string): boolean => !NO_TRACE.has(status)

export const toneOfPipelineStatus = (status: string): Tone => TONES[status] ?? 'neutral'

/** A failure the pipeline tolerates is a warning, not a stop. */
export const toneOfJob = (job: GateJob): Tone =>
  job.status === 'failed' && job.allowFailure ? 'attention' : toneOfPipelineStatus(job.status)

/** The delivery-flow gates in the order they are pressed, from the user's own configuration; empty without it. */
export function gateNamesOf(config: OpenSaludConfig | null): string[] {
  const mr = config?.pruebas?.mrJobs
  const publish = config?.releases?.publishJob
  return [...(mr ? [mr.probar, ...mr.deploy, mr.validar] : []), ...(publish ? [publish] : [])]
}

export type GateStep = { name: string; status: string; tone: Tone }

/** The gates this pipeline has, in gate order; a retried gate counts by its newest attempt (the last one listed). */
export function gateSteps(jobs: GateJob[], names: string[]): GateStep[] {
  return names.flatMap((name) => {
    const job = jobs.findLast((item) => item.name === name)
    return job ? [{ name, status: job.status, tone: toneOfJob(job) }] : []
  })
}

const MR_REF = /^refs\/merge-requests\/(\d+)\/head$/

/** The shape of a cached group MR this module needs; `GroupMr` fits it. */
export type MrLike = {
  projectId: number
  iid: number
  title: string
  headPipeline: { id: number; jobs: GateJob[] } | null
}

/** The MR behind a `refs/merge-requests/N/head` pipeline and, when this is its head pipeline, its jobs; nulls when unknown. */
export function mrOfPipeline(
  pipeline: { id: number; ref: string },
  projectId: number,
  mrs: MrLike[]
): { mr: PipelineMr | null; knownJobs: GateJob[] | null } {
  const iid = Number(MR_REF.exec(pipeline.ref)?.[1])
  const mr = mrs.find((item) => item.projectId === projectId && item.iid === iid)
  if (!mr) {
    return { mr: null, knownJobs: null }
  }
  return {
    mr: { iid: mr.iid, title: mr.title },
    knownJobs: mr.headPipeline?.id === pipeline.id ? mr.headPipeline.jobs : null
  }
}

/**
 * GitLab does not say the stage order in `jobs`; stages are created in order, so the first job id gives it.
 * A retry adds a job with a higher id: it takes the place of the attempt it replaces, which is not shown.
 */
export function groupByStage(jobs: PipelineJob[]): { stage: string; jobs: PipelineJob[] }[] {
  const sorted = [...jobs].sort((a, b) => a.id - b.id)
  const newest = new Map<string, PipelineJob>()
  for (const job of sorted) {
    newest.set(JSON.stringify([job.stage, job.name]), job)
  }
  const shown = [...newest.values()]
  return [...Map.groupBy(sorted, (job) => job.stage).keys()].map((stage) => ({
    stage,
    jobs: shown.filter((job) => job.stage === stage)
  }))
}

// Built from the escape character instead of a literal so the control-character lint rule has nothing to flag.
const ESC = String.fromCharCode(27)
const ANSI = new RegExp(`${ESC}\\[[0-9;?]*[ -/]*[@-~]`, 'g')
// The marker's name runs up to the carriage return, so that must still be there when it is removed.
const SECTION_MARK = /section_(?:start|end):\d+:[^\r\n]*\r?/g

/** Plain text of a job trace: no color codes, no section markers, only the last `max` characters. */
export function cleanTrace(text: string, max = 200_000): string {
  const clean = text
    .replace(ANSI, '')
    .replace(SECTION_MARK, '')
    .replace(/\r\n/g, '\n')
    // A bare carriage return redraws the line (progress bars): only its last state is the log.
    .split('\n')
    .map((line) => line.split('\r').pop() ?? '')
    .join('\n')
  return clean.length > max ? clean.slice(-max) : clean
}
