import { ipcMain } from 'electron'
import type { EntornosConfig, PruebasConfig } from '../../../shared/opensalud/opensalud-config'
import { readOpenSaludConfig, writeOpenSaludEntornosSelection } from '../opensalud-config-file'
import { cachedProjectPath, listProjects, loadProjectEnvs } from './entornos-board'
import { probeEnvironment } from './entornos-health'

// The testing flow names the deploy jobs and the MR list's branch; without it the matrix has no dev slot.
function flow(): { host: string; cfg: EntornosConfig; pruebas: PruebasConfig | null } {
  const { gitlabHost, entornos, pruebas } = readOpenSaludConfig()
  if (!gitlabHost || !entornos) {
    throw new Error('GitLab host or environments configuration is missing')
  }
  return { host: gitlabHost, cfg: entornos, pruebas }
}

// Inputs from the renderer are validated inside the board and health functions.
export function registerEntornosHandlers(): void {
  ipcMain.handle('opensalud:entornos:projects', () => {
    const { host, cfg } = flow()
    return listProjects(host, cfg)
  })
  ipcMain.handle('opensalud:entornos:load', (_event, ref: unknown) => {
    const { host, cfg, pruebas } = flow()
    return loadProjectEnvs(host, cfg, pruebas, ref)
  })
  ipcMain.handle('opensalud:entornos:health', (_event, ref: unknown) =>
    probeEnvironment(flow().cfg, ref)
  )
  ipcMain.handle('opensalud:entornos:setSelection', (_event, ids: unknown) => {
    // The pick is the allowlist of Pipelines and Releases: only projects main itself listed from the group can enter it.
    if (Array.isArray(ids) && ids.some((id) => typeof id !== 'number' || !cachedProjectPath(id))) {
      throw new Error('Unknown project in the selection')
    }
    return writeOpenSaludEntornosSelection(ids)
  })
}
