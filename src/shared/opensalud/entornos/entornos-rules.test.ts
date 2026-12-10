import { describe, expect, it } from 'vitest'
import {
  attemptOf,
  awaitingPlay,
  bundleUrl,
  columnOf,
  deployVerdict,
  devSlotVerdict,
  healthVerdict,
  mirrored,
  visibleColumns
} from './entornos-rules'
import type { DevSlot, EnvDeployment, EnvInfo, ProjectEnvs } from './entornos-types'

const dep = (over: Partial<EnvDeployment> = {}): EnvDeployment => ({
  status: 'success',
  ref: 'v1',
  sha: 'abcdef0123456789',
  deployedAt: '2026-11-01T00:00:00.000Z',
  user: 'ana',
  pipelineUrl: null,
  ...over
})
const env = (over: Partial<EnvInfo> = {}): EnvInfo => ({
  name: 'staging',
  tier: 'staging',
  externalUrl: null,
  webUrl: null,
  deployment: null,
  latest: null,
  pending: null,
  devSlot: null,
  ...over
})
const mrOf = (over: Partial<NonNullable<DevSlot['mr']>> = {}): NonNullable<DevSlot['mr']> => ({
  iid: 1,
  title: 't',
  url: 'u',
  draft: false,
  pipeline: 'running',
  pipelineId: 30014,
  sha: 'abc',
  author: 'ana',
  ...over
})
const slot = (
  mr: DevSlot['mr'],
  pipelineId: number | null = 30014,
  sha: string | null = 'abc'
): DevSlot => ({
  branch: 'b',
  sha,
  pipelineId,
  mr,
  task: null,
  epic: null
})

describe('healthVerdict', () => {
  const html = 'text/html; charset=utf-8'
  it('is down on a bad status, with the status as the note', () => {
    expect(healthVerdict({ ok: false, httpStatus: 503 })).toEqual({
      status: 'down',
      note: { code: 'http', httpStatus: 503 }
    })
  })
  it('trusts only a positive proof: expected text, a non-HTML answer or a loading bundle', () => {
    expect(
      healthVerdict({ ok: true, httpStatus: 200, expect: 'Healthy', bodyMatched: true }).status
    ).toBe('up')
    expect(
      healthVerdict({ ok: true, httpStatus: 200, expect: 'Healthy', bodyMatched: false })
    ).toEqual({ status: 'down', note: { code: 'expect-missing' } })
    expect(
      healthVerdict({ ok: true, httpStatus: 200, contentType: 'application/json' }).status
    ).toBe('up')
  })
  it('does not call an HTML 200 healthy without a bundle to check', () => {
    expect(healthVerdict({ ok: true, httpStatus: 200, contentType: html })).toEqual({
      status: 'unknown',
      note: { code: 'no-script' }
    })
  })
  it('judges an SPA by whether its bundle really downloads', () => {
    const up = healthVerdict({
      ok: true,
      httpStatus: 200,
      contentType: html,
      bundle: { ok: true, httpStatus: 200, contentType: 'text/javascript', path: '/a.js' }
    })
    expect(up).toEqual({ status: 'up', note: { code: 'bundle-ok', path: '/a.js' } })
    const catchAll = healthVerdict({
      ok: true,
      httpStatus: 200,
      contentType: html,
      bundle: { ok: true, httpStatus: 200, contentType: html, path: '/a.js' }
    })
    expect(catchAll.status).toBe('down')
  })
  it('does not call an environment down for a root that answers an error: nobody said what to probe', () => {
    expect(healthVerdict({ ok: false, httpStatus: 404, pathConfigured: false })).toEqual({
      status: 'unknown',
      note: { code: 'http', httpStatus: 404 }
    })
    expect(healthVerdict({ ok: false, httpStatus: 404, pathConfigured: true }).status).toBe('down')
  })
})

describe('bundleUrl', () => {
  const page = 'https://app.example.com/'
  it('prefers a same-origin module script and ignores other origins', () => {
    const doc = [
      '<script src="https://cdn.example.net/x.js"></script>',
      '<script src="/legacy.js"></script>',
      '<script type="module" src="/assets/index.js"></script>'
    ].join('')
    expect(bundleUrl(doc, page)).toBe('https://app.example.com/assets/index.js')
  })
  it('falls back to the first same-origin script and gives null when there is none', () => {
    expect(bundleUrl('<script src="/legacy.js"></script>', page)).toBe(
      'https://app.example.com/legacy.js'
    )
    expect(bundleUrl('<script src="https://cdn.example.net/x.js"></script>', page)).toBeNull()
    expect(bundleUrl('<p>hello</p>', page)).toBeNull()
  })
})

describe('deployVerdict', () => {
  const now = Date.parse('2026-11-23T00:00:00.000Z')
  it('tells no deployment, fresh and stale apart', () => {
    expect(deployVerdict(null, 45, now)).toBe('none')
    expect(deployVerdict(dep({ deployedAt: '2026-11-10T00:00:00.000Z' }), 45, now)).toBe('ok')
    expect(deployVerdict(dep({ deployedAt: '2026-09-01T00:00:00.000Z' }), 45, now)).toBe('stale')
    expect(deployVerdict(dep({ deployedAt: null }), 45, now)).toBe('ok')
  })
})

describe('devSlotVerdict', () => {
  it('is busy for an open, non-draft MR whose deployed pipeline is its head pipeline and has not succeeded', () => {
    expect(devSlotVerdict(slot(mrOf()))).toEqual({
      busy: true,
      reason: { code: 'pending', pipeline: 'running' }
    })
    expect(devSlotVerdict(slot(mrOf({ pipeline: 'failed' }))).busy).toBe(true)
  })
  it('frees dev when the MR has a newer pipeline or commit than the one deployed, never on a missing id or sha', () => {
    expect(devSlotVerdict(slot(mrOf({ pipelineId: 30020 })))).toEqual({
      busy: false,
      reason: { code: 'new-pipeline' }
    })
    expect(devSlotVerdict(slot(mrOf({ pipelineId: null }))).busy).toBe(true)
    expect(devSlotVerdict(slot(mrOf(), null)).busy).toBe(true)
    expect(devSlotVerdict(slot(mrOf({ sha: 'def' })))).toEqual({
      busy: false,
      reason: { code: 'new-commit' }
    })
    expect(devSlotVerdict(slot(mrOf({ sha: null }))).busy).toBe(true)
    expect(devSlotVerdict(slot(mrOf(), 30014, null)).busy).toBe(true)
  })
  it('is free in every other case, and says why', () => {
    expect(devSlotVerdict(slot(null)).reason).toEqual({ code: 'no-mr' })
    expect(devSlotVerdict(slot(mrOf({ draft: true }))).reason).toEqual({ code: 'draft' })
    expect(devSlotVerdict(slot(mrOf({ pipeline: null }))).reason).toEqual({ code: 'no-pipeline' })
    expect(devSlotVerdict(slot(mrOf({ pipeline: 'success' })))).toEqual({
      busy: false,
      reason: { code: 'validated' }
    })
  })
})

describe('awaitingPlay', () => {
  const running = dep({ ref: '2026.12.1', deployedAt: '2026-12-03T09:29:36Z' })
  const newer = dep({ status: 'skipped', ref: '2026.12.3', deployedAt: '2026-12-03T15:19:57Z' })
  it('says a published tag waits only in production, newer and different from what runs', () => {
    expect(awaitingPlay(env({ tier: 'production', deployment: running, pending: newer }))).toEqual(
      newer
    )
    expect(awaitingPlay(env({ tier: 'production', deployment: null, pending: newer }))).toEqual(
      newer
    )
    expect(
      awaitingPlay(env({ tier: 'development', deployment: running, pending: newer }))
    ).toBeNull()
    expect(awaitingPlay(env({ tier: 'production', deployment: running, pending: null }))).toBeNull()
    const older = dep({ status: 'blocked', ref: '2026.11.9', deployedAt: '2026-12-01T00:00:00Z' })
    expect(
      awaitingPlay(env({ tier: 'production', deployment: running, pending: older }))
    ).toBeNull()
    const rerun = { ...newer, ref: running.ref }
    expect(
      awaitingPlay(env({ tier: 'production', deployment: running, pending: rerun }))
    ).toBeNull()
  })
})

describe('mirrored', () => {
  const source = env({ name: 'staging', deployment: dep() })
  it('borrows the source deployment only when the target has none of its own', () => {
    const target = env({ name: 'staging-b' })
    expect(mirrored(target, [source, target], 'staging')).toMatchObject({
      mirrorOf: 'staging',
      deployment: dep()
    })
    const own = env({ name: 'staging-b', deployment: dep({ ref: 'v2' }) })
    expect(mirrored(own, [source, own], 'staging').mirrorOf).toBeUndefined()
    expect(mirrored(target, [target], 'staging').mirrorOf).toBeUndefined()
    expect(mirrored(target, [source, target], undefined).mirrorOf).toBeUndefined()
  })
})

describe('columns', () => {
  it('places an environment by tier, with Mexico production apart by its suffix', () => {
    expect(columnOf({ name: 'development', tier: 'development' })).toBe('development')
    expect(columnOf({ name: 'review/mr-61', tier: 'development' })).toBe('development')
    expect(columnOf({ name: 'staging', tier: 'staging' })).toBe('testing')
    expect(columnOf({ name: 'staging-mx', tier: 'staging' })).toBe('testing')
    expect(columnOf({ name: 'qa', tier: 'testing' })).toBe('testing')
    expect(columnOf({ name: 'production', tier: 'production' })).toBe('production')
    expect(columnOf({ name: 'production-mx', tier: 'production' })).toBe('production-mx')
    expect(columnOf({ name: 'prod_mx', tier: 'production' })).toBe('production-mx')
    expect(columnOf({ name: 'mx', tier: 'other' })).toBe('other')
  })
  it('always shows the three columns of the flow and adds Mexico or other only when some project has one', () => {
    const rows: ProjectEnvs[] = [
      { projectId: 1, envs: [env({ name: 'production', tier: 'production' })] },
      { projectId: 3, envs: [], error: 'boom' }
    ]
    expect(visibleColumns(rows)).toEqual(['development', 'testing', 'production'])
    rows.push({
      projectId: 2,
      envs: [env({ name: 'production-mx', tier: 'production' }), env({ name: 'mx', tier: 'other' })]
    })
    expect(visibleColumns(rows)).toEqual([
      'development',
      'testing',
      'production',
      'production-mx',
      'other'
    ])
  })
})

describe('attemptOf', () => {
  const ok = dep({ deployedAt: '2026-11-10T00:00:00.000Z' })
  it('flags a failed attempt newer than the running version and a running one', () => {
    expect(
      attemptOf(
        env({
          deployment: ok,
          latest: dep({ status: 'failed', deployedAt: '2026-11-12T00:00:00.000Z' })
        })
      )
    ).toBe('failed')
    expect(
      attemptOf(
        env({
          deployment: ok,
          latest: dep({ status: 'running', deployedAt: '2026-11-12T00:00:00.000Z' })
        })
      )
    ).toBe('running')
  })
  it('stays quiet when the latest attempt is the deployed one, older, or missing', () => {
    expect(attemptOf(env({ deployment: ok, latest: ok }))).toBeNull()
    expect(
      attemptOf(
        env({
          deployment: ok,
          latest: dep({ status: 'failed', deployedAt: '2026-11-01T00:00:00.000Z' })
        })
      )
    ).toBeNull()
    expect(attemptOf(env({ deployment: ok }))).toBeNull()
    expect(attemptOf(env({ latest: dep({ status: 'failed' }) }))).toBe('failed')
  })
  it('does not call a refusal a failure: a failed deploy in dev is the delivery flow guard, held or not', () => {
    const devSlot = slot(mrOf())
    const held = dep({ ref: 'refs/merge-requests/1/head', deployedAt: '2026-11-10T00:00:00.000Z' })
    const refused = dep({
      status: 'failed',
      ref: 'refs/merge-requests/2/head',
      deployedAt: '2026-11-12T00:00:00.000Z'
    })
    expect(attemptOf(env({ deployment: held, latest: refused, devSlot }))).toBeNull()
    const validated = slot(mrOf({ pipeline: 'success' }))
    expect(attemptOf(env({ deployment: held, latest: refused, devSlot: validated }))).toBeNull()
    expect(
      attemptOf(env({ deployment: held, latest: { ...refused, status: 'running' }, devSlot }))
    ).toBe('running')
    expect(attemptOf(env({ deployment: held, latest: refused }))).toBe('failed')
    expect(attemptOf(env({ deployment: held, latest: refused, devSlot: slot(null) }))).toBe(
      'failed'
    )
  })
})
