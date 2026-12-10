import { app } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { normalizeGitLabHost } from '../../shared/opensalud/gitlab-host'
import {
  applyConfigPatch,
  EMPTY_OPENSALUD_CONFIG,
  effectiveEntornos,
  parseEntornosConfig,
  parseOpenSaludConfig,
  parsePruebasConfig,
  type OpenSaludConfig
} from '../../shared/opensalud/opensalud-config'

const configPath = (): string => join(app.getPath('userData'), 'opensalud.json')

function readText(): string {
  try {
    return readFileSync(configPath(), 'utf8')
  } catch {
    // No file yet.
    return ''
  }
}

// Everything outside this file sees the environments block already resolved (their own, or the one derived from the testing flow).
const resolved = (config: OpenSaludConfig): OpenSaludConfig => ({
  ...config,
  entornos: effectiveEntornos(config)
})

export function readOpenSaludConfig(): OpenSaludConfig {
  const text = readText()
  return text === '' ? EMPTY_OPENSALUD_CONFIG : resolved(parseOpenSaludConfig(text))
}

/** Writes only `patch` into the user's file: every other key stays exactly as they wrote it. */
function save(patch: Record<string, unknown>): OpenSaludConfig {
  const next = applyConfigPatch(readText(), patch)
  // shortcut: plain write; a crash mid-write leaves a file that parses as "not configured", so upgrade only if more settings land here.
  writeFileSync(configPath(), next)
  return resolved(parseOpenSaludConfig(next))
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('Invalid JSON')
  }
}

/** Throws on an invalid host so the renderer can say so instead of silently saving nothing. */
export function writeOpenSaludGitLabHost(input: string): OpenSaludConfig {
  const host = normalizeGitLabHost(input)
  if (!host) {
    throw new Error('Invalid GitLab host')
  }
  return save({ gitlabHost: host })
}

/** Takes the JSON the user pasted; throws when it is not a complete testing-flow block. */
export function writeOpenSaludPruebas(text: string): OpenSaludConfig {
  const pruebas = parsePruebasConfig(parseJson(text))
  if (!pruebas) {
    throw new Error('Invalid testing-flow configuration')
  }
  return save({ pruebas })
}

/** Takes the JSON the user pasted; throws when it is not a complete environments block. */
export function writeOpenSaludEntornos(text: string): OpenSaludConfig {
  const entornos = parseEntornosConfig(parseJson(text))
  if (!entornos) {
    throw new Error('Invalid environments configuration')
  }
  return save({ entornos })
}

/** The user's own project pick; every other field of the block, known or not, is kept as written. */
export function writeOpenSaludEntornosSelection(ids: unknown): OpenSaludConfig {
  const effective = readOpenSaludConfig().entornos
  if (!effective) {
    throw new Error('Environments are not configured')
  }
  if (
    !Array.isArray(ids) ||
    ids.length > 200 ||
    !ids.every((id) => Number.isInteger(id) && id > 0)
  ) {
    throw new Error('Invalid selection')
  }
  const raw: unknown = parseJson(readText())
  const block = typeof raw === 'object' && raw !== null && 'entornos' in raw ? raw.entornos : null
  // Their own block when it works (kept as written); otherwise the derived one, so the pick has a whole block to live in.
  const own = parseEntornosConfig(block) && typeof block === 'object' && block !== null
  return save({ entornos: { ...(own ? block : effective), selectedProjectIds: ids } })
}
