import { normalizeGitLabHost } from './gitlab-host'
import type { ReviewConfig } from './mrs/mrs-types'
import { parsePruebasConfig, type PruebasConfig } from './pruebas/pruebas-config'
import { parseReleasesConfig } from './releases/releases-config'
import type { ReleasesConfig } from './releases/releases-types'

// The pruebas block lives in its own file (like releases); kept exported from here so its many importers do not move.
export {
  parsePruebasConfig,
  type PruebasConfig,
  type PruebasLabels
} from './pruebas/pruebas-config'

export type EntornosConfig = {
  group: string
  /** The epics project, to tell an epic from a task in the issues a dev MR cites; null disables that. */
  epicsProjectId: number | null
  /** Projects shown until the user picks their own. */
  defaultProjectIds: number[]
  /** The user's own pick; null means "use the defaults". */
  selectedProjectIds: number[] | null
  staleDays: number
  /** Project path -> probe path (for example "/health"). */
  healthPaths: Record<string, string>
  /** Project path -> text that must appear in the probe body. */
  healthExpect: Record<string, string>
  /** Project path -> target environment -> source environment whose deployment it shows. */
  mirrors: Record<string, Record<string, string>>
}

export type OpenSaludConfig = {
  /** Empty until the user sets it: the company host must never be written into this public fork. */
  gitlabHost: string
  /** The company's testing flow (projects, labels, job names); null until the user provides it. */
  pruebas: PruebasConfig | null
  /** The environments view's settings; null until the user provides them. */
  entornos: EntornosConfig | null
  /** Prompt templates for «Review with AI»; always present. */
  review: ReviewConfig
  /** How a task reaches production (publish job, tag pattern, branch); null until the user provides it. */
  releases: ReleasesConfig | null
}

/** The only block with a built-in value: it names no company project. */
export const DEFAULT_REVIEW_CONFIG: ReviewConfig = { default: '/revisar-mr {iid}', byProject: {} }

export const EMPTY_OPENSALUD_CONFIG: OpenSaludConfig = {
  gitlabHost: '',
  pruebas: null,
  entornos: null,
  review: DEFAULT_REVIEW_CONFIG,
  releases: null
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''
const isPositiveInt = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0

const DEFAULT_STALE_DAYS = 45

const isPositiveIntList = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every(isPositiveInt)

function isTextMap(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((item) => typeof item === 'string')
}

// A probe path must stay on the environment's own host: "/x", never "//other" or a full URL.
function isProbePathMap(value: unknown): value is Record<string, string> {
  return (
    isRecord(value) &&
    Object.values(value).every(
      (item) => typeof item === 'string' && item.startsWith('/') && !item.startsWith('//')
    )
  )
}

function isMirrorMap(value: unknown): value is Record<string, Record<string, string>> {
  return isRecord(value) && Object.values(value).every(isTextMap)
}

/** The default unless the block is well-formed: a bad template must not silently launch nothing. */
export function parseReviewConfig(raw: unknown): ReviewConfig {
  if (!isRecord(raw) || !isText(raw.default)) {
    return DEFAULT_REVIEW_CONFIG
  }
  const byProject = raw.byProject ?? {}
  if (!isTextMap(byProject) || !Object.values(byProject).every(isText)) {
    return DEFAULT_REVIEW_CONFIG
  }
  return { default: raw.default, byProject }
}

/** Null unless the block is well-formed; the optional parts fall back to safe defaults. */
export function parseEntornosConfig(raw: unknown): EntornosConfig | null {
  if (!isRecord(raw)) {
    return null
  }
  const { group, defaultProjectIds, selectedProjectIds } = raw
  const epicsProjectId = raw.epicsProjectId ?? null
  const staleDays = raw.staleDays ?? DEFAULT_STALE_DAYS
  const healthPaths = raw.healthPaths ?? {}
  const healthExpect = raw.healthExpect ?? {}
  const mirrors = raw.mirrors ?? {}
  if (
    !isText(group) ||
    !isPositiveIntList(defaultProjectIds) ||
    !(
      selectedProjectIds === null ||
      selectedProjectIds === undefined ||
      isPositiveIntList(selectedProjectIds)
    ) ||
    !isPositiveInt(staleDays) ||
    !(epicsProjectId === null || isPositiveInt(epicsProjectId)) ||
    !isProbePathMap(healthPaths) ||
    !isTextMap(healthExpect) ||
    !isMirrorMap(mirrors)
  ) {
    return null
  }
  return {
    group,
    epicsProjectId,
    defaultProjectIds,
    selectedProjectIds: selectedProjectIds ?? null,
    staleDays,
    healthPaths,
    healthExpect,
    mirrors
  }
}

/** The user's own block, or one derived from the testing flow (same group and epics project) so nobody writes it twice. */
export function effectiveEntornos(config: OpenSaludConfig): EntornosConfig | null {
  if (config.entornos) {
    return config.entornos
  }
  const flow = config.pruebas
  if (!flow) {
    return null
  }
  return {
    group: flow.group,
    epicsProjectId: flow.epicsProjectId,
    defaultProjectIds: flow.flowProjectIds,
    selectedProjectIds: null,
    staleDays: DEFAULT_STALE_DAYS,
    healthPaths: {},
    healthExpect: {},
    mirrors: {}
  }
}

/**
 * The file's new text with only `patch` changed: every other key, including ones this version does not know,
 * stays as the user wrote it. Throws for a file that is not a JSON object, so nothing is ever overwritten blindly.
 */
export function applyConfigPatch(text: string, patch: Record<string, unknown>): string {
  let current: unknown = {}
  if (text.trim() !== '') {
    try {
      current = JSON.parse(text)
    } catch {
      throw new Error('opensalud.json is not valid JSON; fix or delete it before saving')
    }
  }
  if (!isRecord(current)) {
    throw new Error('opensalud.json is not valid JSON; fix or delete it before saving')
  }
  return `${JSON.stringify({ ...current, ...patch }, null, 2)}
`
}

/** False for a file that exists but is not a JSON object: saving over it would destroy what the user wrote. */
export function isConfigObjectText(text: string): boolean {
  if (text.trim() === '') {
    return true
  }
  try {
    return isRecord(JSON.parse(text))
  } catch {
    return false
  }
}

/** Tolerant on purpose: a missing or corrupt file means "not configured", never a crash. */
export function parseOpenSaludConfig(text: string): OpenSaludConfig {
  try {
    const raw: unknown = JSON.parse(text)
    if (!isRecord(raw)) {
      return EMPTY_OPENSALUD_CONFIG
    }
    const host = typeof raw.gitlabHost === 'string' ? normalizeGitLabHost(raw.gitlabHost) : null
    return {
      gitlabHost: host ?? '',
      pruebas: parsePruebasConfig(raw.pruebas),
      entornos: parseEntornosConfig(raw.entornos),
      review: parseReviewConfig(raw.review),
      releases: parseReleasesConfig(raw.releases)
    }
  } catch {
    return EMPTY_OPENSALUD_CONFIG
  }
}
