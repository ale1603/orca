import { ipcMain } from 'electron'
import {
  parseJobAction,
  parseJobRef,
  parseListQuery,
  parsePipelineAction,
  parsePipelineRef
} from '../../../shared/opensalud/pipelines/pipelines-parse'
import type { PruebasConfig } from '../../../shared/opensalud/opensalud-config'
import { scopedProjectIds } from '../../../shared/opensalud/projects-scope'
import { peekGroupMrs } from '../mrs/group-mrs'
import { readOpenSaludConfig } from '../opensalud-config-file'
import { actOnJob, actOnPipeline, jobTrace, listJobs, listPipelines } from './pipelines-board'

/** Read on every call: the renderer never decides which projects are allowed. */
function scope(): { host: string; allowed: number[]; pruebas: PruebasConfig | null } {
  const config = readOpenSaludConfig()
  const allowed = scopedProjectIds(config)
  if (!config.gitlabHost || allowed.length === 0) {
    throw new Error('GitLab host or environments configuration is missing')
  }
  return { host: config.gitlabHost, allowed, pruebas: config.pruebas }
}

export function registerPipelinesHandlers(): void {
  ipcMain.handle('opensalud:pipelines:list', (_event, input: unknown) => {
    const { host, allowed, pruebas } = scope()
    // MR titles come from the group list other sections already read; this never loads it.
    const mrs = pruebas ? peekGroupMrs(host, pruebas.group, pruebas.targetBranch) : undefined
    return listPipelines(host, parseListQuery(input, allowed), mrs ?? [])
  })
  ipcMain.handle('opensalud:pipelines:jobs', (_event, input: unknown) => {
    const { host, allowed } = scope()
    return listJobs(host, parsePipelineRef(input, allowed))
  })
  ipcMain.handle('opensalud:pipelines:trace', (_event, input: unknown) => {
    const { host, allowed } = scope()
    return jobTrace(host, parseJobRef(input, allowed))
  })
  ipcMain.handle('opensalud:pipelines:act', (_event, input: unknown) => {
    const { host, allowed } = scope()
    return actOnJob(host, parseJobAction(input, allowed))
  })
  ipcMain.handle('opensalud:pipelines:actPipeline', (_event, input: unknown) => {
    const { host, allowed } = scope()
    return actOnPipeline(host, parsePipelineAction(input, allowed))
  })
}
