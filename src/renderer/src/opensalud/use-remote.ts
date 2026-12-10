import { useCallback, useEffect, useRef, useState } from 'react'

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

/**
 * `loading`: a request is in flight (spinners). `pending`: there is nothing to show yet for this key
 * (skeletons); a key read before is shown from memory while `loading` asks again. `idle`: a manual read
 * nobody has asked for yet and with nothing in memory (show the load button). `updatedAt`: when the key last settled.
 */
export type Remote<T> = {
  data: T
  error: string | null
  loading: boolean
  pending: boolean
  idle: boolean
  updatedAt: number | null
  reload: () => void
  /**
   * Changes what memory holds for this key after an action GitLab already confirmed, without reading again;
   * every hook on the key sees it. Before a first read there is nothing to change.
   */
  patch: (update: (data: T) => T) => void
}

// The key says what was asked for: data that belongs to another key (an earlier project or filter) is not shown.
type Settled<T> = { key: string; data: T; error: string | null }
type Running = { request: Promise<unknown>; fromReload: boolean }

const CACHE_LIMIT = 200
// What each key last read (successful reads only), when, and the requests still running; all live until the app closes.
const cache = new Map<string, unknown>()
const settledAt = new Map<string, number>()
const running = new Map<string, Running>()
// Hooks mounted elsewhere (the sidebar badge, another section on the same key) show what another hook just read under that key.
const listeners = new Map<string, Set<() => void>>()

/** Each hook uses its own key shape, so a key always holds what its own `load` returned. */
function typed<T>(value: unknown): T {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: keys are prefixed per hook, so the value under a key was produced by that hook's own load.
  return value as T
}

function remember(key: string, data: unknown): void {
  cache.delete(key)
  cache.set(key, data)
  settledAt.set(key, Date.now())
  if (cache.size > CACHE_LIMIT) {
    const [oldest] = cache.keys()
    cache.delete(oldest)
    settledAt.delete(oldest)
  }
  listeners.get(key)?.forEach((listener) => listener())
}

/** Replaces what memory holds under `key` and tells every hook on it; nothing happens for a key never read. */
export function patchRemote<T>(key: string, update: (current: T) => T): void {
  if (cache.has(key)) {
    remember(key, update(typed<T>(cache.get(key))))
  }
}

/**
 * One request per key at a time. A first read joins whatever is running; a reload joins only another reload,
 * never a read that began before the change it follows.
 */
function read<T>(key: string, load: () => Promise<T>, fromReload: boolean): Promise<T> {
  const current = running.get(key)
  if (current && (!fromReload || current.fromReload)) {
    return typed<Promise<T>>(current.request)
  }
  const request = load()
    .then((data) => {
      remember(key, data)
      return data
    })
    .finally(() => {
      if (running.get(key)?.request === request) {
        running.delete(key)
      }
    })
  running.set(key, { request, fromReload })
  return request
}

/**
 * Loads `load()` whenever `key` changes (null = nothing to load); `reload` asks again for the same key.
 * `manual` reads nothing until `reload` is called; before that it shows what memory holds, and afterwards a key
 * memory already has is not read again unless `reload` asks (coming back to a page the user already loaded).
 */
export function useRemote<T>(
  key: string | null,
  empty: T,
  load: () => Promise<T>,
  manual = false
): Remote<T> {
  const [nonce, setNonce] = useState(0)
  const [settled, setSettled] = useState<Settled<T> | null>(null)
  const [loading, setLoading] = useState(false)
  const [, rerender] = useState(0)
  // The `reload` already served, so a key change does not count as the user asking again.
  const served = useRef(0)

  useEffect(() => {
    if (key === null) {
      return undefined
    }
    // Another hook re-read this key: what this one settled is older than memory, so memory is shown. A hook that
    // never settled holds null already, and React skips a same-value set, so the re-render is asked for apart.
    const listener = (): void => {
      setSettled(null)
      rerender((n) => n + 1)
    }
    const set = listeners.get(key) ?? new Set<() => void>()
    set.add(listener)
    listeners.set(key, set)
    return () => {
      set.delete(listener)
      if (set.size === 0) {
        listeners.delete(key)
      }
    }
  }, [key])

  useEffect(() => {
    if (key === null) {
      return undefined
    }
    const asked = nonce !== served.current
    served.current = nonce
    if (manual && !asked && (nonce === 0 || cache.has(key))) {
      return undefined
    }
    let stale = false
    setLoading(true)
    read(key, load, asked)
      .then((data) => !stale && setSettled({ key, data, error: null }))
      .catch((error: unknown) => {
        if (!stale) {
          setSettled({
            key,
            data: cache.has(key) ? typed<T>(cache.get(key)) : empty,
            error: errorText(error)
          })
        }
      })
      .finally(() => !stale && setLoading(false))
    // The request goes on for memory, not for this hook: a key that changes mid-flight leaves no spinner behind.
    return () => {
      stale = true
      setLoading(false)
    }
    // `load` and `empty` are rebuilt on every render; `key` is what identifies the request.
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- the key stands for every input of `load`.
  }, [key, nonce])

  const reload = useCallback(() => setNonce((n) => n + 1), [])
  const patch = useCallback(
    (update: (data: T) => T) => {
      if (key === null || !cache.has(key)) {
        return
      }
      cache.set(key, update(typed<T>(cache.get(key))))
      // This hook's own settled copy would shadow memory: drop it so the render reads the patched value, like every other hook on the key.
      setSettled(null)
      listeners.get(key)?.forEach((listener) => listener())
    },
    [key]
  )
  const remembered = key !== null && cache.has(key)
  const current: Settled<T> | null =
    key === null
      ? null
      : settled?.key === key
        ? settled
        : remembered
          ? { key, data: typed<T>(cache.get(key)), error: null }
          : null
  const nothing = key !== null && current === null
  const idle = manual && nonce === 0 && nothing
  return {
    data: current?.data ?? empty,
    error: current?.error ?? null,
    loading: loading || (nothing && !idle),
    pending: nothing && !idle,
    idle,
    updatedAt: key === null ? null : (settledAt.get(key) ?? null),
    reload,
    patch
  }
}
