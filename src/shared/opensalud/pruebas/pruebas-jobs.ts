// Jobs of the delivery flow: which are flow jobs, their order, what button each one gets, and why one failed.
import type { PruebasConfig } from '../opensalud-config'
import type { DecoratedJob, JobConfirm, PruebasJob } from './pruebas-types'

const flowJobNames = (cfg: PruebasConfig): Set<string> =>
  new Set([
    ...Object.values(cfg.epicJobs),
    cfg.mrJobs.probar,
    ...cfg.mrJobs.deploy,
    cfg.mrJobs.validar
  ])
export const epicOrder = (cfg: PruebasConfig): string[] => [
  cfg.epicJobs.probar,
  cfg.epicJobs.validar,
  cfg.epicJobs.devolver,
  cfg.epicJobs.mergear
]
export const mrOrder = (cfg: PruebasConfig): string[] => [
  cfg.mrJobs.probar,
  ...cfg.mrJobs.deploy,
  cfg.mrJobs.validar
]

/* ---------- a failed job's trace ---------- */

const ANSI = new RegExp(`${String.fromCharCode(27)}[[][0-9;?]*[A-Za-z]`, 'g')
// The runner prefixes each line with `<date> <nn><O|E>[+] `; E is stderr, where the bot says why it refuses.
const TRACE_LINE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z[ ]+[0-9]{2}([OE])[+]?[ ]?(.*)$/

export function traceReason(text: string, max = 15): string[] {
  const out: string[] = []
  for (const line of text.replace(ANSI, '').split(String.fromCharCode(10))) {
    const match = TRACE_LINE.exec(line.trimEnd())
    if (match && match[1] === 'E' && match[2].trim() !== '') {
      out.push(match[2].trimEnd())
    }
  }
  return out.slice(-max)
}

/* ---------- jobs: button, confirmation and order ---------- */

/** `ctx.probarStatus` is the MR's probar job status; `ctx.pipelineStatus` the status of the job's pipeline. */
export function decorateJob(
  job: PruebasJob,
  ctx: { probarStatus?: string; pipelineStatus?: string },
  cfg: PruebasConfig
): DecoratedJob {
  let action: DecoratedJob['action'] = null
  if (ctx.pipelineStatus !== 'canceled') {
    if (job.status === 'manual') {
      action = 'play'
    } else if (job.status === 'failed' || job.status === 'canceled') {
      action = 'retry'
    }
  }
  let confirm: JobConfirm | null = null
  if (job.name === cfg.epicJobs.mergear) {
    confirm = 'merge'
  } else if (job.name === cfg.epicJobs.devolver) {
    confirm = 'return'
  } else if (job.name === cfg.mrJobs.validar && ctx.probarStatus !== 'success') {
    confirm = 'no-dev' // validating without going through dev
  }
  return { ...job, flow: flowJobNames(cfg).has(job.name), action, confirm: action ? confirm : null }
}

export function orderJobs<T extends { name: string }>(jobs: T[], names: string[]): T[] {
  const rank = (job: T): number => {
    const index = names.indexOf(job.name)
    return index === -1 ? names.length : index
  }
  return [...jobs].sort((a, b) => rank(a) - rank(b))
}
