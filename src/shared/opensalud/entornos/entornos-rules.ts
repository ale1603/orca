// Pure rules of the environments view (no network). Ported from Monstro: they decide what each cell says.
import type {
  Attempt,
  BundleProbe,
  DeployVerdict,
  DevReason,
  DevSlot,
  EnvDeployment,
  EnvInfo,
  HealthNote,
  HealthStatus,
  ProjectEnvs
} from './entornos-types'

const HTML = /text\/html/i
const DAY_MS = 86_400_000

/**
 * Verdict of an environment's health probe. Three states on purpose: a 200 is not "healthy", because a
 * single-page app answers 200 with its index on any path. `up` needs positive proof: a non-HTML answer, the
 * configured text in the body, or a bundle that really downloads. An HTML 200 without proof is `unknown`.
 */
export function healthVerdict(input: {
  ok: boolean
  httpStatus: number
  contentType?: string
  expect?: string
  bodyMatched?: boolean | null
  bundle?: BundleProbe | null
  /** False when nobody said what to probe, so the root was asked: its error proves nothing. */
  pathConfigured?: boolean
}): { status: HealthStatus; note: HealthNote | null } {
  if (!input.ok) {
    const status = input.pathConfigured === false ? 'unknown' : 'down'
    return { status, note: { code: 'http', httpStatus: input.httpStatus } }
  }
  if (input.expect) {
    return input.bodyMatched
      ? { status: 'up', note: null }
      : { status: 'down', note: { code: 'expect-missing' } }
  }
  if (!HTML.test(input.contentType ?? '')) {
    return { status: 'up', note: null }
  }
  const bundle = input.bundle
  if (!bundle) {
    return { status: 'unknown', note: { code: 'no-script' } }
  }
  // An asset that comes back as HTML is the SPA's catch-all (index with 200), not the bundle.
  if (bundle.ok && !HTML.test(bundle.contentType)) {
    return { status: 'up', note: { code: 'bundle-ok', path: bundle.path } }
  }
  return {
    status: 'down',
    note: { code: 'bundle-failed', path: bundle.path, httpStatus: bundle.httpStatus }
  }
}

const SCRIPT_TAG = /<script([^>]*)>/gi
const SRC_ATTR = /(?:^|[ \t])src[ \t]*=[ \t]*["']([^"']+)["']/i
const MODULE_ATTR = /(?:^|[ \t])type[ \t]*=[ \t]*["']module["']/i

/**
 * The script that proves the deployed front is whole: the first same-origin module script (the Vite or Nuxt
 * entry), else the first same-origin script. Other origins say nothing about our deployment.
 * shortcut: a regex over the HTML, not a parser; fine for today's Vite, Nuxt and WordPress indexes.
 */
export function bundleUrl(html: string, pageUrl: string): string | null {
  const origin = new URL(pageUrl).origin
  const scripts: { url: string; module: boolean }[] = []
  for (const match of html.matchAll(SCRIPT_TAG)) {
    const attrs = match[1]
    const src = SRC_ATTR.exec(attrs)?.[1]
    if (!src) {
      continue
    }
    try {
      const url = new URL(src, pageUrl)
      if (url.origin === origin) {
        scripts.push({ url: url.toString(), module: MODULE_ATTR.test(attrs) })
      }
    } catch {
      // A malformed src says nothing about the deployment.
    }
  }
  return (scripts.find((script) => script.module) ?? scripts[0])?.url ?? null
}

export function deployVerdict(
  deployment: EnvDeployment | null,
  staleDays: number,
  now: number
): DeployVerdict {
  if (!deployment) {
    return 'none'
  }
  const days = deployment.deployedAt ? (now - Date.parse(deployment.deployedAt)) / DAY_MS : 0
  return deployment.deployedAt && days > staleDays ? 'stale' : 'ok'
}

/**
 * Who holds the dev slot. It replicates `isDevBusy` of the delivery flow (`dev-slot.cjs`, `main`), which is
 * what really blocks: busy means an open, non-draft MR whose head pipeline is the one that went up and has not
 * succeeded. QA validating, going Draft, merging, closing or pushing a newer pipeline or commit frees it. A pipeline
 * id or a sha missing on either side is checked only when known, as there. If the rule changes there, it changes here.
 */
export function devSlotVerdict(slot: DevSlot): { busy: boolean; reason: DevReason } {
  const mr = slot.mr
  if (!mr) {
    return { busy: false, reason: { code: 'no-mr' } }
  }
  if (mr.draft) {
    return { busy: false, reason: { code: 'draft' } }
  }
  if (!mr.pipeline) {
    return { busy: false, reason: { code: 'no-pipeline' } }
  }
  if (slot.pipelineId !== null && mr.pipelineId !== null && slot.pipelineId !== mr.pipelineId) {
    return { busy: false, reason: { code: 'new-pipeline' } }
  }
  if (slot.sha && mr.sha && slot.sha !== mr.sha) {
    return { busy: false, reason: { code: 'new-commit' } }
  }
  if (mr.pipeline === 'success') {
    return { busy: false, reason: { code: 'validated' } }
  }
  return { busy: true, reason: { code: 'pending', pipeline: mr.pipeline } }
}

/**
 * A production tag published but not deployed: the newest deployment nobody ran, when it is newer than what runs
 * and of another ref. Outside production a pending deployment is noise (a ▶ of a branch pipeline).
 */
export function awaitingPlay(env: EnvInfo): EnvDeployment | null {
  const pending = env.pending
  if (env.tier !== 'production' || !pending) {
    return null
  }
  const deployed = env.deployment?.deployedAt
  if (deployed && pending.deployedAt && Date.parse(pending.deployedAt) <= Date.parse(deployed)) {
    return null
  }
  return pending.ref !== null && pending.ref === env.deployment?.ref ? null : pending
}

/** An environment with no deployment of its own shows its source's, never the source's URL. */
export function mirrored(
  target: EnvInfo,
  envs: EnvInfo[],
  sourceName: string | undefined
): EnvInfo {
  if (!sourceName || target.deployment) {
    return target
  }
  const source = envs.find((candidate) => candidate.name === sourceName)
  return source?.deployment
    ? { ...target, deployment: source.deployment, mirrorOf: sourceName }
    : target
}

export type EnvColumn = 'development' | 'testing' | 'production' | 'production-mx' | 'other'

const COLUMN_ORDER: EnvColumn[] = ['development', 'testing', 'production', 'production-mx', 'other']
const ALWAYS: EnvColumn[] = ['development', 'testing', 'production']
const MX = /(?:^|[-_])mx$/i

/** The tier a column takes its color from. */
export const COLUMN_TIER: Record<EnvColumn, string> = {
  development: 'development',
  testing: 'staging',
  production: 'production',
  'production-mx': 'production',
  other: 'other'
}

/** Where an environment lands: by tier, with Mexico's production apart by its suffix (staging-mx stays with the test environments). */
export function columnOf(env: { name: string; tier: string }): EnvColumn {
  if (env.tier === 'production') {
    return MX.test(env.name) ? 'production-mx' : 'production'
  }
  if (env.tier === 'development') {
    return 'development'
  }
  if (env.tier === 'staging' || env.tier === 'testing') {
    return 'testing'
  }
  return 'other'
}

/** The three columns of the flow always; Mexico and «other» only when some project has such an environment. */
export function visibleColumns(rows: ProjectEnvs[]): EnvColumn[] {
  const present = new Set(rows.flatMap((row) => row.envs.map(columnOf)))
  return COLUMN_ORDER.filter((column) => ALWAYS.includes(column) || present.has(column))
}

/** A failed or running attempt newer than the deployed version: the last success alone would hide it. */
export function attemptOf(env: EnvInfo): Attempt | null {
  const latest = env.latest
  if (!latest || (latest.status !== 'failed' && latest.status !== 'running')) {
    return null
  }
  const deployed = env.deployment?.deployedAt
  if (deployed && latest.deployedAt && Date.parse(latest.deployedAt) <= Date.parse(deployed)) {
    return null
  }
  // In dev the delivery flow's guard (dev busy, Draft, no Approve, back-end first) records its refusals as failed
  // deployments, and they outlive the lock that caused them; a real failure of an MR already shows in its pipeline.
  // Without an MR (a plain `development` deploy) nothing else carries the failure, so it stays.
  if (latest.status === 'failed' && env.devSlot?.mr) {
    return null
  }
  return latest.status
}
