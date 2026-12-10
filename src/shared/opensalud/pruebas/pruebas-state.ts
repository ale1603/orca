// State of an epic, of an MR and of a whole task, derived from its jobs.
import type { PruebasConfig } from '../opensalud-config'
import { decorateJob, epicOrder, mrOrder, orderJobs } from './pruebas-jobs'
import type {
  EpicPipeline,
  EpicState,
  MrDetail,
  MrDetailInput,
  MrState,
  PruebasJob,
  TaskDetail,
  TaskState
} from './pruebas-types'

const ACTIVE = new Set([
  'running',
  'pending',
  'created',
  'preparing',
  'waiting_for_resource',
  'scheduled'
])
// Jobs that advance by themselves. `created` does not: later phases always wait in `created`.
const LIVE = new Set([...ACTIVE].filter((status) => status !== 'created'))

/** A pipeline round that is not over: running, queued or waiting for a person to press play. */
export const isOpenPipeline = (status: string): boolean => status === 'manual' || ACTIVE.has(status)

/* ---------- state ---------- */

const STATE_RANK: Partial<Record<TaskState, number>> = {
  draft: 0,
  'no-pipeline': 0,
  unknown: 0,
  'probar-ready': 1,
  'probar-failed': 1,
  deploying: 2,
  'deploy-failed': 2,
  'in-dev': 3,
  'validate-failed': 3,
  'merge-ready': 4
}

type JobLike = Pick<PruebasJob, 'name' | 'status' | 'allowFailure'>

// A deploy that found no base from probar exits with 86, which GitLab reports as a tolerated failure: a notice, not a red state.
const hardFailed = (job: JobLike): boolean => job.status === 'failed' && !job.allowFailure

export function mrState(jobs: JobLike[], cfg: PruebasConfig): MrState {
  if (jobs.length === 0) {
    return 'no-pipeline'
  }
  const probar = jobs.find((job) => job.name === cfg.mrJobs.probar)
  const validar = jobs.find((job) => job.name === cfg.mrJobs.validar)
  const deploys = jobs.filter((job) => cfg.mrJobs.deploy.includes(job.name))
  if (validar?.status === 'success') {
    return 'merge-ready'
  }
  if (validar?.status === 'failed') {
    return 'validate-failed'
  }
  // probar comes before every deploy: when it failed they never had a base, and retrying them would not help.
  if (probar?.status === 'failed') {
    return 'probar-failed'
  }
  if (deploys.some(hardFailed)) {
    return 'deploy-failed'
  }
  if (deploys.length > 0 && deploys.every((job) => job.status === 'success')) {
    return 'in-dev'
  }
  // Before probar is pressed the deploys wait in `created`: that is not deploying yet.
  if (probar?.status === 'manual') {
    return 'probar-ready'
  }
  if (deploys.some((job) => ACTIVE.has(job.status))) {
    return 'deploying'
  }
  return 'unknown'
}

/** A task without an epic goes with its most backward MR. */
export function worstState(states: MrState[]): TaskState {
  if (states.length === 0) {
    return 'no-mrs'
  }
  return states.reduce((worst, state) =>
    (STATE_RANK[state] ?? 0) < (STATE_RANK[worst] ?? 0) ? state : worst
  )
}

/** `pipelineStatus` null means the epic has no pipeline; `mrStates` is the state of each of its MRs. */
export function epicState(
  jobs: PruebasJob[],
  pipelineStatus: string | null,
  mrStates: MrState[],
  cfg: PruebasConfig
): EpicState {
  // A Draft MR is still being written: the task waits for its developer, whatever this round's jobs say.
  if (mrStates.includes('draft')) {
    return 'waiting-draft'
  }
  if (!pipelineStatus) {
    return 'no-pipeline'
  }
  if (pipelineStatus === 'canceled') {
    return 'canceled'
  }
  const by = (name: string): PruebasJob | undefined => jobs.find((job) => job.name === name)
  const probar = by(cfg.epicJobs.probar)
  const validar = by(cfg.epicJobs.validar)
  const mergear = by(cfg.epicJobs.mergear)
  if (mergear?.status === 'success') {
    return 'merged'
  }
  // validar is allow_failure: when it fails, mergear can still sit in manual. Report what happened, not what can be pressed.
  if (validar?.status === 'failed') {
    return 'validar-failed'
  }
  if (mergear && ACTIVE.has(mergear.status) && mergear.status !== 'created') {
    return 'mergeando'
  }
  if (mergear?.status === 'failed') {
    return 'mergear-failed'
  }
  if (mergear?.status === 'manual') {
    return 'mergear-ready'
  }
  if (validar && ACTIVE.has(validar.status) && validar.status !== 'created') {
    return 'validando'
  }
  if (probar?.status === 'failed') {
    return 'probar-failed'
  }
  if (probar?.status === 'manual') {
    return 'probar-ready'
  }
  if (probar?.status === 'canceled') {
    return 'canceled'
  }
  if (probar?.status === 'success') {
    if (mrStates.includes('deploy-failed')) {
      return 'deploy-failed'
    }
    // validar is already manual while MRs are still deploying: not ready until every MR is in dev.
    if (mrStates.some((state) => state !== 'in-dev' && state !== 'merge-ready')) {
      return 'probando'
    }
    return validar?.status === 'manual' ? 'validar-ready' : 'probando'
  }
  if (probar && ACTIVE.has(probar.status)) {
    return 'probando'
  }
  return 'unknown'
}

/** What the renderer gets for a task: ordered jobs with their button, each MR's state and the task's. */
export function summarize(
  input: { epicIid: number | null; epic: EpicPipeline | null; mrs: MrDetailInput[] },
  cfg: PruebasConfig
): TaskDetail {
  const mrs: MrDetail[] = input.mrs.map((mr) => {
    const ctx = {
      probarStatus: mr.jobs.find((job) => job.name === cfg.mrJobs.probar)?.status,
      pipelineStatus: mr.pipeline?.status
    }
    return {
      ...mr,
      jobs: orderJobs(mr.jobs, mrOrder(cfg)).map((job) => decorateJob(job, ctx, cfg)),
      // A failed detail is not "no pipeline": say we do not know, so no write action is offered.
      // A Draft MR is still being written, whatever its last pipeline says.
      state: mr.error ? 'unknown' : mr.draft ? 'draft' : mrState(mr.jobs, cfg)
    }
  })
  const epicJobs = input.epic?.jobs ?? []
  const live = [...epicJobs, ...mrs.flatMap((mr) => mr.jobs)].some((job) => LIVE.has(job.status))
  if (input.epicIid === null) {
    return { epic: null, mrs, state: worstState(mrs.map((mr) => mr.state)), live }
  }
  const pipelineStatus = input.epic ? input.epic.status : null
  const state = epicState(
    epicJobs,
    pipelineStatus,
    mrs.map((mr) => mr.state),
    cfg
  )
  return {
    epic: {
      pipeline: input.epic
        ? { id: input.epic.id, status: input.epic.status, url: input.epic.url }
        : null,
      jobs: orderJobs(epicJobs, epicOrder(cfg)).map((job) =>
        decorateJob(job, { pipelineStatus: pipelineStatus ?? undefined }, cfg)
      ),
      state
    },
    mrs,
    state,
    live
  }
}
