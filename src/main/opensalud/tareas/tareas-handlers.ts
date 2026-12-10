import { ipcMain } from 'electron'
import type { PruebasConfig } from '../../../shared/opensalud/opensalud-config'
import {
  parseComment,
  parseDetailRef,
  parseTodoId
} from '../../../shared/opensalud/tareas/tareas-parse'
import { readOpenSaludConfig } from '../opensalud-config-file'
import { loadAssigned, loadDetail, loadMentions, markTodoDone, postComment } from './tareas-board'

/** The host always comes from the configuration; a host sent by the renderer is only checked against it. */
function host(): string {
  const { gitlabHost } = readOpenSaludConfig()
  if (!gitlabHost) {
    throw new Error('GitLab host configuration is missing')
  }
  return gitlabHost
}

/** The Assigned view needs the flow's group as well: it names the project whose issues are the epics. */
function flow(): PruebasConfig {
  const { pruebas } = readOpenSaludConfig()
  if (!pruebas) {
    throw new Error('Testing flow configuration is missing')
  }
  return pruebas
}

export function registerTareasHandlers(): void {
  ipcMain.handle('opensalud:tareas:assigned', () => loadAssigned(host(), flow()))
  ipcMain.handle('opensalud:tareas:mentions', () => loadMentions(host()))
  ipcMain.handle('opensalud:tareas:done', (_event, todoId: unknown) =>
    markTodoDone(host(), parseTodoId(todoId))
  )
  ipcMain.handle('opensalud:tareas:detail', (_event, input: unknown) => {
    const gitlabHost = host()
    return loadDetail(gitlabHost, parseDetailRef(input, gitlabHost))
  })
  ipcMain.handle('opensalud:tareas:comment', (_event, input: unknown) => {
    const gitlabHost = host()
    return postComment(gitlabHost, parseComment(input, gitlabHost))
  })
}
