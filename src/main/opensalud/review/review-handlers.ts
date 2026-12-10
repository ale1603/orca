import { ipcMain } from 'electron'
import {
  parseDraftCreate,
  parseDraftRef,
  parseDraftUpdate
} from '../../../shared/opensalud/review/review-parse'
import { parseDetailRef } from '../../../shared/opensalud/tareas/tareas-parse'
import { readOpenSaludConfig } from '../opensalud-config-file'
import { createDraft, deleteDraft, listDrafts, publishDrafts, updateDraft } from './review-board'

/** The host always comes from the configuration; a host sent by the renderer is only compared with it. */
function host(): string {
  const { gitlabHost } = readOpenSaludConfig()
  if (!gitlabHost) {
    throw new Error('GitLab host configuration is missing')
  }
  return gitlabHost
}

export function registerReviewHandlers(): void {
  ipcMain.handle('opensalud:review:drafts', (_event, input: unknown) => {
    const gitlabHost = host()
    return listDrafts(gitlabHost, parseDetailRef(input, gitlabHost))
  })
  ipcMain.handle('opensalud:review:create', (_event, input: unknown) => {
    const gitlabHost = host()
    return createDraft(gitlabHost, parseDraftCreate(input, gitlabHost))
  })
  ipcMain.handle('opensalud:review:update', (_event, input: unknown) => {
    const gitlabHost = host()
    return updateDraft(gitlabHost, parseDraftUpdate(input, gitlabHost))
  })
  ipcMain.handle('opensalud:review:delete', (_event, input: unknown) => {
    const gitlabHost = host()
    return deleteDraft(gitlabHost, parseDraftRef(input, gitlabHost))
  })
  ipcMain.handle('opensalud:review:publish', (_event, input: unknown) => {
    const gitlabHost = host()
    return publishDrafts(gitlabHost, parseDetailRef(input, gitlabHost))
  })
}
