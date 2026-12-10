type Entry = { at: number; value: unknown }

export type TtlCache = {
  /** The value stored under `key` if it is younger than `ttlMs`; `undefined` when missing or expired (a stored `null` is a value). */
  get: <T>(key: string, ttlMs: number, now?: number) => T | undefined
  set: (key: string, value: unknown, now?: number) => void
  /** Drops every key that starts with `prefix`; returns how many. */
  invalidatePrefix: (prefix: string) => number
  size: () => number
}

/** Each key says what was asked for (host + endpoint or query + parameters), so a value is only ever read by whoever wrote that key. */
export function createTtlCache(limit = 500): TtlCache {
  const entries = new Map<string, Entry>()
  return {
    get<T>(key: string, ttlMs: number, now = Date.now()): T | undefined {
      const hit = entries.get(key)
      if (!hit) {
        return undefined
      }
      if (now - hit.at >= ttlMs) {
        entries.delete(key)
        return undefined
      }
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the key names the request, so its value is what that request's loader returned.
      return hit.value as T
    },
    set(key, value, now = Date.now()) {
      entries.delete(key)
      entries.set(key, { at: now, value })
      if (entries.size > limit) {
        const [oldest] = entries.keys()
        entries.delete(oldest)
      }
    },
    invalidatePrefix(prefix) {
      let dropped = 0
      for (const key of entries.keys()) {
        if (key.startsWith(prefix)) {
          entries.delete(key)
          dropped += 1
        }
      }
      return dropped
    },
    size: () => entries.size
  }
}
