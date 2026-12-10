import { ipcMain } from 'electron'
import { parseProjectRef } from '../../../shared/opensalud/pipelines/pipelines-parse'
import { scopedProjectIds } from '../../../shared/opensalud/projects-scope'
import { readOpenSaludConfig } from '../opensalud-config-file'
import { loadProjectRelease } from './releases-board'

export function registerReleasesHandlers(): void {
  ipcMain.handle('opensalud:releases:project', (_event, input: unknown) => {
    const config = readOpenSaludConfig()
    const allowed = scopedProjectIds(config)
    if (!config.gitlabHost || !config.releases || allowed.length === 0) {
      throw new Error('GitLab host, environments or releases configuration is missing')
    }
    const { projectId } = parseProjectRef(input, allowed)
    return loadProjectRelease(config.gitlabHost, config.releases, projectId)
  })
}
