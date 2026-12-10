import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { glabExecFileAsync } from '../git/command-runner/hosted-cli/glab-exec-file'
import { extractExecError } from '../git/command-runner/process-capture/exec-error'
import { acquire, glabApiWithHeaders, release } from '../gitlab/requests/glab-request-admission'
import { parseGlabJsonList } from '../gitlab/requests/glab-api-response'
import type { ActionResult } from '../../shared/opensalud/pipelines/pipelines-types'
import {
  BUDGET_PER_MINUTE,
  createCallCounter,
  type CallBudget
} from '../../shared/opensalud/call-counter'
import { createTtlCache } from '../../shared/opensalud/ttl-cache'
import {
  field,
  isJson,
  jsonList,
  nextPage,
  num,
  str,
  type Json
} from '../../shared/opensalud/json-read'

const PAGE_SIZE = 100
const MAX_PAGES = 5
/** Lists several sections share (group MRs, group projects, epic hierarchy): one read serves them all for this long. */
export const SHARED_TTL_MS = 30_000
/** What never changes once read: a finished job's trace, `user` for a host. */
export const IMMUTABLE_TTL_MS = Number.POSITIVE_INFINITY

export {
  bool,
  field,
  isJson,
  jsonList,
  num,
  str,
  strings,
  type Json
} from '../../shared/opensalud/json-read'

const counter = createCallCounter()
const cache = createTtlCache()
const inFlight = new Map<string, Promise<unknown>>()

function typed<T>(value: unknown): T {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a key names one request, so what runs under it was produced by that request's loader.
  return value as T
}

/** Every process this module starts waits for one of Orca's 4 GitLab slots and is counted against the budget. */
async function admitted<T>(run: () => Promise<T>): Promise<T> {
  await acquire()
  counter.record()
  try {
    return await run()
  } finally {
    release()
  }
}

/** Calls made in the last minute, for the header of every OpenSalud section. */
export const budget = (): CallBudget => ({
  lastMinute: counter.lastMinute(),
  limit: BUDGET_PER_MINUTE
})

/**
 * `load()` at most once per `key` within `ttlMs`; callers asking while it runs share that one request.
 * Keys are `${host}:${endpoint}` for REST and `${host}:graphql:${name}:${params}` for GraphQL.
 */
export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get<T>(key, ttlMs)
  if (hit !== undefined) {
    return Promise.resolve(hit)
  }
  const running = inFlight.get(key)
  if (running) {
    return typed<Promise<T>>(running)
  }
  const request = load()
    .then((value) => {
      cache.set(key, value)
      return value
    })
    .finally(() => {
      inFlight.delete(key)
    })
  inFlight.set(key, request)
  return request
}

/** What the cache holds under `key` right now (shared lists, 30 s), without loading anything. */
export function peek<T>(key: string): T | undefined {
  return cache.get<T>(key, SHARED_TTL_MS)
}

export type GitLabUser = { id: number; username: string }

/** Who is signed in on `host`, read once while the app lives; a failed read is not remembered. */
export const glabUser = (host: string): Promise<GitLabUser> =>
  cached(`${host}:user`, IMMUTABLE_TTL_MS, async () => {
    const user = await glabGet(host, 'user')
    const me = { id: num(field(user, 'id')), username: str(field(user, 'username')) }
    if (!me.id || !me.username) {
      throw new Error('GitLab did not say who you are')
    }
    return me
  })

/** A write drops what this module remembers about the touched project and every shared GraphQL list, which the write may have changed. */
function forget(host: string, endpoint: string): void {
  const [kind, id] = endpoint.split('/')
  if (kind === 'projects' && id) {
    cache.invalidatePrefix(`${host}:projects/${id}`)
  }
  cache.invalidatePrefix(`${host}:graphql:`)
}

// Some POSTs (approve, cancel) may answer with an empty body, which is still a success.
const parseBody = (stdout: string): unknown => (stdout.trim() === '' ? null : JSON.parse(stdout))

// The host is passed explicitly: glab's default host is gitlab.com, where the company token gets a 401.
export async function glabGet(host: string, endpoint: string): Promise<unknown> {
  const { stdout } = await admitted(() => glabExecFileAsync(['api', '--hostname', host, endpoint]))
  return JSON.parse(stdout)
}

export async function glabGetText(
  host: string,
  endpoint: string,
  timeout?: number
): Promise<string> {
  const { stdout } = await admitted(() =>
    glabExecFileAsync(['api', '--hostname', host, endpoint], timeout ? { timeout } : {})
  )
  return stdout
}

/** A GraphQL read that keeps a partial answer: GitLab replies 200 with `data` for what it could serve and `errors` for the rest. */
export async function glabGraphqlLenient(
  host: string,
  query: string
): Promise<{ data: unknown; errors: string[] }> {
  const { stdout } = await admitted(() =>
    glabExecFileAsync(['api', '--hostname', host, 'graphql', '-f', `query=${query}`])
  )
  const body: unknown = JSON.parse(stdout)
  return {
    data: field(body, 'data'),
    errors: jsonList(field(body, 'errors')).map((error) => str(error.message))
  }
}

/** A GraphQL read; GraphQL answers 200 with an `errors` list on failure, which is thrown here. */
export async function glabGraphql(host: string, query: string): Promise<unknown> {
  const { data, errors } = await glabGraphqlLenient(host, query)
  if (errors.length > 0) {
    throw new Error(errors.join('; '))
  }
  return data
}

/** A JSON list answer; anything else (an error object glab let through) is an error, not an empty list. */
export async function glabGetList(host: string, endpoint: string): Promise<Json[]> {
  const body = await glabGet(host, endpoint)
  if (!Array.isArray(body)) {
    throw new Error('GitLab did not answer with a list')
  }
  return body.filter(isJson)
}

async function readPage(
  host: string,
  endpoint: string,
  page: number
): Promise<{ rows: unknown[]; next: number | null }> {
  const separator = endpoint.includes('?') ? '&' : '?'
  const { body, headers } = await admitted(() =>
    glabApiWithHeaders([
      '--hostname',
      host,
      `${endpoint}${separator}per_page=${PAGE_SIZE}&page=${page}`
    ])
  )
  const rows = parseGlabJsonList<unknown>(body)
  return { rows, next: nextPage(headers['x-next-page'], page, rows.length, PAGE_SIZE) }
}

/** Every page GitLab names, one after another, up to the cap; `truncated` says a page beyond the cap was named. */
export async function glabGetAll(
  host: string,
  endpoint: string
): Promise<{ rows: Json[]; truncated: boolean }> {
  const rows: Json[] = []
  let page: number | null = 1
  while (page !== null && page <= MAX_PAGES) {
    const result = await readPage(host, endpoint, page)
    rows.push(...result.rows.filter(isJson))
    page = result.next
  }
  return { rows, truncated: page !== null }
}

/** POST, PUT or DELETE with an optional JSON body; glab reads the body from a file, which is removed afterwards. */
export async function glabSend(
  host: string,
  method: 'POST' | 'PUT' | 'DELETE',
  endpoint: string,
  body?: unknown
): Promise<unknown> {
  forget(host, endpoint)
  const args = ['api', '--hostname', host, '--method', method]
  if (body === undefined) {
    const { stdout } = await admitted(() => glabExecFileAsync([...args, endpoint]))
    return parseBody(stdout)
  }
  const dir = mkdtempSync(join(tmpdir(), 'opensalud-'))
  try {
    const file = join(dir, 'body.json')
    writeFileSync(file, JSON.stringify(body))
    const { stdout } = await admitted(() =>
      glabExecFileAsync([
        ...args,
        '-H',
        'Content-Type: application/json',
        '--input',
        file,
        endpoint
      ])
    )
    return parseBody(stdout)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

export const glabPost = (host: string, endpoint: string, body?: unknown): Promise<unknown> =>
  glabSend(host, 'POST', endpoint, body)

/** What GitLab refused (permissions, state) as a message, for a change that did not go through. */
export function glabFailure(error: unknown): { ok: false; message: string } {
  const { stderr } = extractExecError(error)
  return {
    ok: false,
    message: stderr.trim() || (error instanceof Error ? error.message : String(error))
  }
}

/** Runs a change against GitLab; a refusal (permissions, state) comes back as its message instead of throwing. */
export async function glabAttempt(run: () => Promise<unknown>): Promise<ActionResult> {
  try {
    await run()
    return { ok: true }
  } catch (error) {
    return glabFailure(error)
  }
}

/** A POST that changes GitLab. */
export const glabAction = (host: string, endpoint: string, body?: unknown): Promise<ActionResult> =>
  glabAttempt(() => glabPost(host, endpoint, body))

/** Runs `fn` over `items` with at most `limit` in flight, keeping the input order. */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const out: R[] = []
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next++
      out[index] = await fn(items[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}
