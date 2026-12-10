// What comes from the renderer is not trusted: every id and kind is validated against the configuration.
import type { PruebasConfig } from '../opensalud-config'
import type { MrRef } from './pruebas-types'

/* ---------- what comes from the renderer is not trusted ---------- */

const isPositiveInt = (value: number): boolean => Number.isInteger(value) && value > 0

export function parseAct(
  input: { project?: unknown; jobId?: unknown; kind?: unknown; motivo?: unknown } | undefined,
  cfg: PruebasConfig
): { project: number; jobId: number; kind: 'play' | 'retry'; motivo: string } {
  const project = Number(input?.project)
  if (![cfg.epicsProjectId, ...cfg.flowProjectIds].includes(project)) {
    throw new Error('Invalid project')
  }
  const jobId = Number(input?.jobId)
  if (!/^[0-9]+$/.test(String(input?.jobId)) || !isPositiveInt(jobId)) {
    throw new Error('Invalid job')
  }
  const kind = input?.kind
  if (kind !== 'play' && kind !== 'retry') {
    throw new Error('Invalid action')
  }
  const motivo = typeof input?.motivo === 'string' ? input.motivo.trim().slice(0, 500) : ''
  return { project, jobId, kind, motivo: kind === 'play' ? motivo : '' }
}

export function parseEpicIid(value: unknown): number {
  if (!/^[1-9][0-9]*$/.test(String(value))) {
    throw new Error('Invalid epic number')
  }
  return Number(value)
}

export function parseMrRef(value: unknown, cfg: PruebasConfig): MrRef {
  const candidate = typeof value === 'object' && value !== null ? value : {}
  const projectId = Number('projectId' in candidate ? candidate.projectId : Number.NaN)
  const iid = Number('iid' in candidate ? candidate.iid : Number.NaN)
  if (!cfg.flowProjectIds.includes(projectId) || !isPositiveInt(iid)) {
    throw new Error('Invalid MR')
  }
  return { projectId, iid }
}

export function parseTaskRef(
  input: { epicIid?: unknown; mrs?: unknown } | undefined,
  cfg: PruebasConfig
): { epicIid: number | null; mrs: MrRef[] } {
  const epicIid =
    input?.epicIid === null || input?.epicIid === undefined ? null : parseEpicIid(input.epicIid)
  const mrs = input?.mrs
  if (!Array.isArray(mrs) || mrs.length > 30) {
    throw new Error('Invalid MRs')
  }
  return { epicIid, mrs: mrs.map((mr: unknown) => parseMrRef(mr, cfg)) }
}
