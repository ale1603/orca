import { ipcMain } from 'electron'
import { budget } from './glab-api'
import {
  readOpenSaludConfig,
  writeOpenSaludEntornos,
  writeOpenSaludGitLabHost,
  writeOpenSaludPruebas
} from './opensalud-config-file'
import { registerEntornosHandlers } from './entornos/entornos-handlers'
import { registerMrsHandlers } from './mrs/mrs-handlers'
import { registerPipelinesHandlers } from './pipelines/pipelines-handlers'
import { registerReleasesHandlers } from './releases/releases-handlers'
import { registerReviewHandlers } from './review/review-handlers'
import { registerTareasHandlers } from './tareas/tareas-handlers'
import { registerPruebasHandlers } from './pruebas/pruebas-handlers'

export function registerOpenSaludHandlers(): void {
  ipcMain.handle('opensalud:config:get', () => readOpenSaludConfig())
  ipcMain.handle('opensalud:config:setGitLabHost', (_event, host: unknown) =>
    writeOpenSaludGitLabHost(typeof host === 'string' ? host : '')
  )
  ipcMain.handle('opensalud:config:setPruebas', (_event, text: unknown) =>
    writeOpenSaludPruebas(typeof text === 'string' ? text : '')
  )
  ipcMain.handle('opensalud:config:setEntornos', (_event, text: unknown) =>
    writeOpenSaludEntornos(typeof text === 'string' ? text : '')
  )
  // Local only: how many glab calls the last minute cost, for the header of every section.
  ipcMain.handle('opensalud:budget:get', () => budget())
  registerPruebasHandlers()
  registerEntornosHandlers()
  registerMrsHandlers()
  registerPipelinesHandlers()
  registerReleasesHandlers()
  registerReviewHandlers()
  registerTareasHandlers()
}
