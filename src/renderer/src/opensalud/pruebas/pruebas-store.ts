import { create } from 'zustand'
import {
  EMPTY_OPENSALUD_CONFIG,
  type OpenSaludConfig,
  type PruebasConfig
} from '../../../../shared/opensalud/opensalud-config'
import {
  effectiveState,
  sectionOf,
  type Section
} from '../../../../shared/opensalud/pruebas/pruebas-sections'
import type { PruebasList, PruebasTask } from '../../../../shared/opensalud/pruebas/pruebas-types'

const FILTER_KEY = 'opensalud:pruebas-labels'
const MINE_KEY = 'opensalud:pruebas-mine'
const CONCURRENCY = 4

export type CardSection = Section | 'loading'

export const cardSection = (task: PruebasTask, cfg: PruebasConfig): CardSection => {
  if (task.error) {
    return 'error'
  }
  const state = effectiveState(task, cfg)
  return state ? sectionOf(state) : 'loading'
}

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

function readFilter(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(FILTER_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

function readMine(): boolean {
  try {
    return localStorage.getItem(MINE_KEY) === '1'
  } catch {
    return false
  }
}

function writeFilter(labels: string[]): void {
  try {
    localStorage.setItem(FILTER_KEY, JSON.stringify(labels))
  } catch {
    // Private mode or blocked storage: the filter just does not survive a restart.
  }
}

type PruebasStore = {
  /** null while the saved configuration is being read. */
  config: OpenSaludConfig | null
  status: 'idle' | 'loading' | 'ready' | 'error'
  tasks: PruebasTask[]
  errors: PruebasList['errors']
  truncated: boolean
  updatedAt: number | null
  lastError: string | null
  /** The last refresh failed while older data is still on screen. */
  refreshFailed: boolean
  selectedLabels: string[]
  mineOnly: boolean
  readConfig: () => Promise<void>
  load: (options?: { silent?: boolean }) => Promise<void>
  reloadTask: (key: string) => Promise<void>
  setSelectedLabels: (labels: string[]) => void
  setMineOnly: (value: boolean) => void
}

// One list load at a time; a second caller waits for the one in flight instead of returning with nothing on screen.
let inFlight: Promise<void> | null = null
// Latest detail request per card: a slower, older response must not bring back an old button.
const detailSeq = new Map<string, number>()

export const usePruebasStore = create<PruebasStore>((set, get) => {
  const patchTask = (key: string, patch: Partial<PruebasTask>): void =>
    set((state) => ({
      tasks: state.tasks.map((task) => (task.key === key ? { ...task, ...patch } : task))
    }))

  const loadDetail = async (task: PruebasTask): Promise<void> => {
    const seq = (detailSeq.get(task.key) ?? 0) + 1
    detailSeq.set(task.key, seq)
    const current = (): boolean => detailSeq.get(task.key) === seq
    try {
      const detail = await window.api.opensalud.pruebas.task({
        epicIid: task.epicIid,
        mrs: task.mrs.map(({ projectId, iid }) => ({ projectId, iid }))
      })
      if (current()) {
        patchTask(task.key, { detail, error: undefined })
      }
    } catch (error) {
      if (current()) {
        patchTask(task.key, { error: errorText(error) })
      }
    }
  }

  return {
    config: null,
    status: 'idle',
    tasks: [],
    errors: [],
    truncated: false,
    updatedAt: null,
    lastError: null,
    refreshFailed: false,
    selectedLabels: readFilter(),
    mineOnly: readMine(),

    readConfig: async () => {
      try {
        set({ config: await window.api.opensalud.config.get() })
      } catch {
        set({ config: EMPTY_OPENSALUD_CONFIG })
      }
    },

    load: async ({ silent = false } = {}) => {
      if (inFlight) {
        // A background load may be running when the page opens: show the spinner and wait for it.
        if (!silent && get().tasks.length === 0) {
          set({ status: 'loading', lastError: null })
        }
        return inFlight
      }
      if (!silent) {
        set({ status: get().tasks.length > 0 ? 'ready' : 'loading', lastError: null })
      }
      inFlight = (async (): Promise<void> => {
        try {
          const list = await window.api.opensalud.pruebas.list()
          // Keep what is already known about a card while its detail reloads, so it does not flash empty.
          const known = new Map(get().tasks.map((task) => [task.key, task]))
          const tasks = list.tasks.map((task) => {
            const previous = known.get(task.key)
            return previous?.detail ? { ...task, detail: previous.detail } : task
          })
          set({
            tasks,
            errors: list.errors,
            truncated: list.truncated,
            status: 'ready',
            updatedAt: Date.now(),
            refreshFailed: false,
            lastError: null
          })
          let next = 0
          const worker = async (): Promise<void> => {
            while (next < tasks.length) {
              await loadDetail(tasks[next++])
            }
          }
          await Promise.all(Array.from({ length: Math.min(CONCURRENCY, tasks.length) }, worker))
          set({ updatedAt: Date.now() })
        } catch (error) {
          // A silent refresh must not wipe good data: keep it and mark it stale.
          if (get().tasks.length > 0) {
            set({ refreshFailed: true, lastError: errorText(error) })
          } else {
            set({ status: 'error', lastError: errorText(error) })
          }
        } finally {
          inFlight = null
        }
      })()
      return inFlight
    },

    reloadTask: async (key) => {
      const task = get().tasks.find((candidate) => candidate.key === key)
      if (task) {
        await loadDetail(task)
      }
    },

    setSelectedLabels: (labels) => {
      writeFilter(labels)
      set({ selectedLabels: labels })
    },

    setMineOnly: (value) => {
      try {
        localStorage.setItem(MINE_KEY, value ? '1' : '0')
      } catch {
        // Blocked storage: the choice just does not survive a restart.
      }
      set({ mineOnly: value })
    }
  }
})

export const selectActionCount = (state: PruebasStore): number => {
  const cfg = state.config?.pruebas
  return cfg ? state.tasks.filter((task) => cardSection(task, cfg) === 'action').length : 0
}

/** The configuration a flow needs, or null while the page must ask for it. Not a selector: it builds a new object. */
export const flowOf = (
  config: OpenSaludConfig | null
): { host: string; cfg: PruebasConfig } | null =>
  config?.gitlabHost && config.pruebas ? { host: config.gitlabHost, cfg: config.pruebas } : null
