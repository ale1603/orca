import { create } from 'zustand'
import type { EntornosConfig } from '../../../../shared/opensalud/opensalud-config'
import type {
  HealthResult,
  ProjectEnvs
} from '../../../../shared/opensalud/entornos/entornos-types'

const PROJECT_CONCURRENCY = 4
const PROBE_CONCURRENCY = 6

export type RowState = { data: ProjectEnvs | null; loading: boolean }
export type ProbeState = { result: HealthResult | null; probing: boolean }

export const probeKey = (projectId: number, envName: string): string => `${projectId}:${envName}`

/** The projects on screen: the user's own pick, or the defaults until there is one. */
export const selectedIds = (cfg: EntornosConfig): number[] =>
  cfg.selectedProjectIds ?? cfg.defaultProjectIds

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

// Probes wait for a free slot, so a dozen projects do not open a hundred connections at once.
const probeQueue: (() => Promise<void>)[] = []
let activeProbes = 0
function enqueueProbe(job: () => Promise<void>): void {
  probeQueue.push(job)
  const pump = (): void => {
    while (activeProbes < PROBE_CONCURRENCY && probeQueue.length > 0) {
      const next = probeQueue.shift()
      if (next) {
        activeProbes++
        void next().finally(() => {
          activeProbes--
          pump()
        })
      }
    }
  }
  pump()
}

// Latest request per project: an older, slower answer must not overwrite a newer one.
const rowSeq = new Map<number, number>()
let loadingAll = false

type EntornosStore = {
  rows: Record<number, RowState>
  probes: Record<string, ProbeState>
  updatedAt: number | null
  loading: boolean
  loadAll: (ids: number[]) => Promise<void>
  loadProject: (id: number) => Promise<void>
  setSelection: (ids: number[]) => Promise<void>
}

export const useEntornosStore = create<EntornosStore>((set, get) => {
  const probe = async (projectId: number, envName: string): Promise<void> => {
    const key = probeKey(projectId, envName)
    const previous = get().probes[key]?.result ?? null
    set((state) => ({ probes: { ...state.probes, [key]: { result: previous, probing: true } } }))
    let result: HealthResult
    try {
      result = await window.api.opensalud.entornos.health({ projectId, envName })
    } catch (error) {
      result = {
        status: 'down',
        httpStatus: 0,
        ms: 0,
        url: '',
        note: { code: 'error', message: errorText(error) }
      }
    }
    set((state) => ({ probes: { ...state.probes, [key]: { result, probing: false } } }))
  }

  const loadProject = async (id: number): Promise<void> => {
    const seq = (rowSeq.get(id) ?? 0) + 1
    rowSeq.set(id, seq)
    const previous = get().rows[id]?.data ?? null
    set((state) => ({ rows: { ...state.rows, [id]: { data: previous, loading: true } } }))
    let data: ProjectEnvs
    try {
      data = await window.api.opensalud.entornos.load({ projectId: id })
    } catch (error) {
      data = { projectId: id, envs: [], error: errorText(error) }
    }
    if (rowSeq.get(id) !== seq) {
      return
    }
    // A row that fails keeps what it showed and says why; only a row that never loaded is empty.
    if (data.error && data.envs.length === 0 && previous) {
      data = { ...data, envs: previous.envs }
    }
    set((state) => ({ rows: { ...state.rows, [id]: { data, loading: false } } }))
    for (const env of data.envs) {
      if (env.externalUrl) {
        enqueueProbe(() => probe(id, env.name))
      }
    }
  }

  return {
    rows: {},
    probes: {},
    updatedAt: null,
    loading: false,

    loadProject,

    loadAll: async (ids) => {
      if (loadingAll) {
        return
      }
      loadingAll = true
      set({ loading: true })
      try {
        let next = 0
        const worker = async (): Promise<void> => {
          while (next < ids.length) {
            await loadProject(ids[next++])
          }
        }
        await Promise.all(Array.from({ length: Math.min(PROJECT_CONCURRENCY, ids.length) }, worker))
        set({ updatedAt: Date.now() })
      } finally {
        loadingAll = false
        set({ loading: false })
      }
    },

    setSelection: async (ids) => {
      await window.api.opensalud.entornos.setSelection(ids)
      // Before the first load nothing is on screen, so picking a project must not read anything either.
      if (get().updatedAt === null) {
        return
      }
      for (const id of ids) {
        if (!get().rows[id]) {
          void loadProject(id)
        }
      }
    }
  }
})
