import { ipcMain } from 'electron'
import type { PruebasConfig } from '../../../shared/opensalud/opensalud-config'
import { readOpenSaludConfig } from '../opensalud-config-file'
import {
  actOnJob,
  loadPruebasList,
  loadPruebasTask,
  newEpicPipeline,
  runMrPipeline
} from './pruebas-board'

function flow(): { host: string; cfg: PruebasConfig } {
  const { gitlabHost, pruebas } = readOpenSaludConfig()
  if (!gitlabHost || !pruebas) {
    throw new Error('GitLab host or testing-flow configuration is missing')
  }
  return { host: gitlabHost, cfg: pruebas }
}

// Every input from the renderer is validated inside the board functions (parse* in the shared rules).
export function registerPruebasHandlers(): void {
  ipcMain.handle('opensalud:pruebas:list', () => {
    const { host, cfg } = flow()
    return loadPruebasList(host, cfg)
  })
  ipcMain.handle('opensalud:pruebas:task', (_event, ref: unknown) => {
    const { host, cfg } = flow()
    return loadPruebasTask(host, cfg, ref)
  })
  ipcMain.handle('opensalud:pruebas:act', (_event, input: unknown) => {
    const { host, cfg } = flow()
    return actOnJob(host, cfg, input)
  })
  ipcMain.handle('opensalud:pruebas:newPipeline', (_event, epicIid: unknown) => {
    const { host, cfg } = flow()
    return newEpicPipeline(host, cfg, epicIid)
  })
  ipcMain.handle('opensalud:pruebas:runMrPipeline', (_event, mr: unknown) => {
    const { host, cfg } = flow()
    return runMrPipeline(host, cfg, mr)
  })
}
