// Which color family says what, for Pruebas and Entornos. The classes live in the renderer; this is only the mapping.
import { sectionOf, type Section } from './pruebas/pruebas-sections'
import type { TaskState } from './pruebas/pruebas-types'

export type Tone = 'attention' | 'progress' | 'danger' | 'success' | 'neutral'

/** What an environment cell shows, from most to least urgent. */
export type CellState =
  | 'failed'
  | 'running'
  | 'awaiting'
  | 'busy'
  | 'free'
  | 'stale'
  | 'none'
  | 'ok'

const SECTION_TONE: Record<Section | 'loading', Tone> = {
  action: 'attention',
  mergeable: 'success',
  running: 'progress',
  waiting: 'neutral',
  error: 'danger',
  'in-pruebas': 'progress',
  loading: 'neutral'
}

export const toneOfSection = (section: Section | 'loading'): Tone => SECTION_TONE[section]

// Nobody knows the status: nothing to color.
export const toneOfState = (state: TaskState): Tone =>
  state === 'unknown' ? 'neutral' : SECTION_TONE[sectionOf(state)]

const CELL_TONE: Record<CellState, Tone> = {
  ok: 'success',
  free: 'success',
  busy: 'attention',
  awaiting: 'attention',
  stale: 'attention',
  running: 'progress',
  failed: 'danger',
  none: 'neutral'
}

export const toneOfCell = (state: CellState): Tone => CELL_TONE[state]

export function toneOfTier(tier: string): Tone {
  if (tier === 'development') {
    return 'progress'
  }
  if (tier === 'staging') {
    return 'attention'
  }
  return tier === 'production' ? 'success' : 'neutral'
}
