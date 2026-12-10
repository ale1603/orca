import { ipcMain } from 'electron'
import type { PruebasConfig } from '../../../shared/opensalud/opensalud-config'
import { asRecord } from '../../../shared/opensalud/json-read'
import type { ApproveResult } from '../../../shared/opensalud/mrs/mrs-types'
import {
  parseAssignInput,
  parseDraftInput,
  parseReviewerInput
} from '../../../shared/opensalud/mrs/mrs-edit'
import { parseDetailRef } from '../../../shared/opensalud/tareas/tareas-parse'
import { readOpenSaludConfig } from '../opensalud-config-file'
import { glabAttempt, glabPost, glabUser } from '../glab-api'
import { loadMrState, setAssigned, setDraft, setReviewer } from './mrs-edit-board'
import { loadReviewBoard, loadReviewMr } from './review-board'

function configuredHost(): string {
  const { gitlabHost } = readOpenSaludConfig()
  if (!gitlabHost) {
    throw new Error('GitLab host configuration is missing')
  }
  return gitlabHost
}

function flowConfig(): { host: string; cfg: PruebasConfig } {
  const { gitlabHost, pruebas } = readOpenSaludConfig()
  if (!gitlabHost || !pruebas) {
    throw new Error('GitLab host or testing-flow configuration is missing')
  }
  return { host: gitlabHost, cfg: pruebas }
}

/** Approve or revoke, always on the configured host: a renderer that names another host is refused, not obeyed. */
const approve = (input: unknown): Promise<ApproveResult> =>
  glabAttempt(async () => {
    const host = configuredHost()
    const ref = parseDetailRef(input, host)
    const action = asRecord(input).revoke === true ? 'unapprove' : 'approve'
    await glabPost(
      host,
      `projects/${encodeURIComponent(ref.projectPath)}/merge_requests/${ref.iid}/${action}`
    )
  })

// Every handler talks to the configured host only, whatever the renderer says; the renderer's host is checked, never used.
export function registerMrsHandlers(): void {
  // Only the configured host has a signed-in user this app knows: an MR from another host gets null.
  ipcMain.handle('opensalud:mrs:me', async (_event, gitlabHost: unknown) => {
    const host = configuredHost()
    if (gitlabHost !== host) {
      return null
    }
    return glabUser(host)
      .then((user) => user.username)
      .catch(() => null)
  })
  ipcMain.handle('opensalud:mrs:approve', (_event, input: unknown) => approve(input))
  ipcMain.handle('opensalud:mrs:board', () => {
    const { host, cfg } = flowConfig()
    return loadReviewBoard(host, cfg)
  })
  ipcMain.handle('opensalud:mrs:one', (_event, input: unknown) => {
    const { host, cfg } = flowConfig()
    return loadReviewMr(host, cfg, parseDetailRef(input, host))
  })
  ipcMain.handle('opensalud:mrs:state', (_event, input: unknown) => {
    const host = configuredHost()
    return loadMrState(host, parseDetailRef(input, host), readOpenSaludConfig().pruebas)
  })
  ipcMain.handle('opensalud:mrs:setDraft', (_event, input: unknown) => {
    const host = configuredHost()
    return setDraft(host, parseDraftInput(input, host))
  })
  ipcMain.handle('opensalud:mrs:setAssigned', (_event, input: unknown) => {
    const host = configuredHost()
    return setAssigned(host, parseAssignInput(input, host))
  })
  ipcMain.handle('opensalud:mrs:setReviewer', (_event, input: unknown) => {
    const host = configuredHost()
    return setReviewer(host, parseReviewerInput(input, host))
  })
}
