import type { PruebasConfig } from '../opensalud-config'
import type {
  DecoratedJob,
  JobConfirm,
  MrDetail,
  PruebasTask,
  TaskDetail,
  TaskState
} from './pruebas-types'

export type Section = 'action' | 'mergeable' | 'running' | 'waiting' | 'error' | 'in-pruebas'

// Exhaustive on purpose: a new state from the rules must be placed in a section before this compiles.
const SECTION: Record<TaskState, Section> = {
  mergeable: 'mergeable',
  'in-pruebas': 'in-pruebas',
  returned: 'waiting',
  draft: 'waiting',
  'waiting-draft': 'waiting',
  'no-mrs': 'waiting',
  'probar-ready': 'action',
  'validar-ready': 'action',
  'mergear-ready': 'action',
  'no-pipeline': 'action',
  'in-dev': 'action',
  'merge-ready': 'action',
  probando: 'running',
  validando: 'running',
  mergeando: 'running',
  deploying: 'running',
  merged: 'running',
  unknown: 'running',
  'probar-failed': 'error',
  'validar-failed': 'error',
  'mergear-failed': 'error',
  'deploy-failed': 'error',
  'validate-failed': 'error',
  canceled: 'error'
}

export const sectionOf = (state: TaskState): Section => SECTION[state]

export type PrimaryLabel = 'probar' | 'validar' | 'mergear' | 'reintentar'

export type PrimaryAction =
  | {
      type: 'job'
      label: PrimaryLabel
      projectId: number
      jobId: number
      kind: 'play' | 'retry'
      confirm: JobConfirm | null
    }
  | { type: 'newPipeline'; epicIid: number }
  | { type: 'runMrPipeline'; projectId: number; iid: number }
  | { type: 'openMr'; url: string }
  | null

function fromJob(job: DecoratedJob | undefined, label: PrimaryLabel): PrimaryAction {
  if (!job || !job.action) {
    return null
  }
  return {
    type: 'job',
    label: job.action === 'retry' ? 'reintentar' : label,
    projectId: job.projectId,
    jobId: job.id,
    kind: job.action,
    confirm: job.confirm
  }
}

const jobNamed = (jobs: DecoratedJob[], name: string | undefined): DecoratedJob | undefined =>
  jobs.find((job) => job.name === name)

const isOneOf = <T extends string>(value: T, options: T[]): boolean => options.includes(value)

function epicAction(detail: TaskDetail, epicIid: number, cfg: PruebasConfig): PrimaryAction {
  const jobs = detail.epic?.jobs ?? []
  const state = detail.state
  if (isOneOf(state, ['no-pipeline', 'canceled'])) {
    return { type: 'newPipeline', epicIid }
  }
  if (isOneOf(state, ['probar-ready', 'probar-failed'])) {
    return fromJob(jobNamed(jobs, cfg.epicJobs.probar), 'probar')
  }
  if (isOneOf(state, ['validar-ready', 'validar-failed'])) {
    return fromJob(jobNamed(jobs, cfg.epicJobs.validar), 'validar')
  }
  if (isOneOf(state, ['mergear-ready', 'mergear-failed'])) {
    return fromJob(jobNamed(jobs, cfg.epicJobs.mergear), 'mergear')
  }
  return null
}

function mrAction(mr: MrDetail, task: PruebasTask, cfg: PruebasConfig): PrimaryAction {
  const state = mr.state
  if (isOneOf(state, ['probar-ready', 'probar-failed'])) {
    return fromJob(jobNamed(mr.jobs, cfg.mrJobs.probar), 'probar')
  }
  if (isOneOf(state, ['in-dev', 'validate-failed'])) {
    return fromJob(jobNamed(mr.jobs, cfg.mrJobs.validar), 'validar')
  }
  if (state === 'deploy-failed') {
    const failed = mr.jobs.find(
      (job) => cfg.mrJobs.deploy.includes(job.name) && job.status === 'failed' && !job.allowFailure
    )
    return fromJob(failed, 'reintentar')
  }
  if (state === 'merge-ready') {
    const url = task.mrs.find((m) => m.projectId === mr.projectId && m.iid === mr.iid)?.url
    return { type: 'openMr', url: url ?? task.url }
  }
  if (state === 'no-pipeline' && task.epicIid === null) {
    return { type: 'runMrPipeline', projectId: mr.projectId, iid: mr.iid }
  }
  return null
}

/** What the card shows: the task's label wins over its round (returned, ready to merge and in pruebas are decided by people and the bot). */
export function effectiveState(task: PruebasTask, cfg: PruebasConfig): TaskState | null {
  if (!task.detail) {
    return null
  }
  const { devuelta, listaParaMergear, enPruebas } = cfg.labels
  if (task.label === devuelta) {
    return 'returned'
  }
  if (listaParaMergear !== null && task.label === listaParaMergear) {
    return 'mergeable'
  }
  if (enPruebas !== null && task.label === enPruebas) {
    return 'in-pruebas'
  }
  return task.detail.state
}

/** The one button a card shows: the next step the person can take, or null when there is none. */
export function primaryAction(task: PruebasTask, cfg: PruebasConfig): PrimaryAction {
  const detail = task.detail
  const state = effectiveState(task, cfg)
  if (!detail || state === null || state === 'returned' || state === 'in-pruebas') {
    return null
  }
  if (state === 'mergeable') {
    // The round is validated: only the Maintainer's merge button is left (GitLab checks the role when pressed).
    return fromJob(jobNamed(detail.epic?.jobs ?? [], cfg.epicJobs.mergear), 'mergear')
  }
  if (task.epicIid !== null) {
    const fromEpic = epicAction(detail, task.epicIid, cfg)
    if (fromEpic) {
      return fromEpic
    }
    // An epic whose state comes from its MRs (a failed deploy): act on the MR that holds it back.
    const holdingBack = detail.mrs.find((mr) => mr.state === 'deploy-failed')
    return holdingBack ? mrAction(holdingBack, task, cfg) : null
  }
  // Without an epic the task takes its most backward MR's state, so act on that MR.
  const worst = detail.mrs.find((mr) => mr.state === detail.state)
  return worst ? mrAction(worst, task, cfg) : null
}

/** The flow jobs of one pipeline a person can press from its menu, without the one the card button already offers. */
export const actionableJobs = (jobs: DecoratedJob[], primaryJobId: number | null): DecoratedJob[] =>
  jobs.filter((job) => job.flow && job.action && job.id !== primaryJobId)

/** A job outside the flow (tests, analysis) failed: the state chip would not show it. */
export function hasHiddenFailure(detail: TaskDetail): boolean {
  const jobs = [...(detail.epic?.jobs ?? []), ...detail.mrs.flatMap((mr) => mr.jobs)]
  return jobs.some((job) => !job.flow && job.status === 'failed')
}
