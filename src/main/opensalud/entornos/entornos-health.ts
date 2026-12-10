import type { EntornosConfig } from '../../../shared/opensalud/opensalud-config'
import { bundleUrl, healthVerdict } from '../../../shared/opensalud/entornos/entornos-rules'
import type { BundleProbe, HealthResult } from '../../../shared/opensalud/entornos/entornos-types'
import { isJson } from '../glab-api'
import { cachedProjectPath, externalUrlOf } from './entornos-board'

const TIMEOUT_MS = 8000
const BODY_CAP = 200_000
const HTML = /text\/html/i

const own = (map: Record<string, string>, key: string): string =>
  Object.hasOwn(map, key) ? map[key] : ''

/**
 * Probes one environment's `external_url`. The URL and the project path both come from caches this process
 * filled itself, so the renderer cannot steer it to another host or to another project's settings. It never
 * throws for a failed probe: that is a `down` result.
 */
export async function probeEnvironment(cfg: EntornosConfig, input: unknown): Promise<HealthResult> {
  const request = isJson(input) ? input : {}
  const projectId = Number(request.projectId)
  const envName = typeof request.envName === 'string' ? request.envName : ''
  const baseUrl = externalUrlOf(projectId, envName)
  if (!baseUrl || !/^https?:[/][/]/.test(baseUrl)) {
    throw new Error('Unknown environment')
  }
  const path = cachedProjectPath(projectId)
  const expect = own(cfg.healthExpect, path)
  const probePath = own(cfg.healthPaths, path)
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  const target = new URL(probePath, base)
  // A probe path is validated to start with "/", but the check that matters is the one made right before fetching.
  if (target.origin !== new URL(base).origin) {
    throw new Error('Probe path leaves the environment host')
  }
  const targetUrl = target.toString()
  const started = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  const headers = { 'User-Agent': 'opensalud-orca' }
  try {
    const res = await fetch(targetUrl, { signal: controller.signal, redirect: 'follow', headers })
    const ms = Date.now() - started
    const contentType = res.headers.get('content-type') ?? ''
    let bodyMatched: boolean | null = null
    let bundle: BundleProbe | null = null
    if (expect && res.ok) {
      bodyMatched = (await res.text()).slice(0, BODY_CAP).includes(expect)
    } else if (res.ok && HTML.test(contentType)) {
      // An SPA answers 200 on any path, so its bundle is what proves the front is whole.
      const src = bundleUrl((await res.text()).slice(0, BODY_CAP), res.url || targetUrl)
      if (src) {
        const asset = await fetch(src, { signal: controller.signal, headers })
        void asset.body?.cancel().catch(() => undefined)
        bundle = {
          ok: asset.ok,
          httpStatus: asset.status,
          contentType: asset.headers.get('content-type') ?? '',
          path: new URL(src).pathname
        }
      }
    }
    const { status, note } = healthVerdict({
      ok: res.ok,
      httpStatus: res.status,
      contentType,
      expect,
      bodyMatched,
      bundle,
      pathConfigured: probePath !== ''
    })
    return { status, httpStatus: res.status, ms, url: targetUrl, note }
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError'
    return {
      status: 'down',
      httpStatus: 0,
      ms: Date.now() - started,
      url: targetUrl,
      note: aborted
        ? { code: 'timeout' }
        : { code: 'error', message: error instanceof Error ? error.message : String(error) }
    }
  } finally {
    clearTimeout(timer)
  }
}
