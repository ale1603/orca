// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { patchRemote, useRemote } from './use-remote'

afterEach(() => {
  cleanup()
})

it('a manual read waits for reload, and coming back to it shows memory without reading again', async () => {
  const load = vi.fn(async () => 'fresh')
  const first = renderHook(() => useRemote('test:manual', 'empty', load, true))
  expect(first.result.current.idle).toBe(true)
  expect(load).not.toHaveBeenCalled()

  act(() => first.result.current.reload())
  await waitFor(() => expect(first.result.current.data).toBe('fresh'))
  expect(first.result.current.idle).toBe(false)
  expect(load).toHaveBeenCalledTimes(1)
  first.unmount()

  const again = renderHook(() => useRemote('test:manual', 'empty', load, true))
  expect(again.result.current.data).toBe('fresh')
  expect(again.result.current.idle).toBe(false)
  expect(load).toHaveBeenCalledTimes(1)
})

it('after the first reload a new key is read once and a key already in memory is not read again', async () => {
  const load = vi.fn(async (id: string) => id)
  const { result, rerender } = renderHook(
    ({ id }) => useRemote(`test:keys:${id}`, '', () => load(id), true),
    { initialProps: { id: 'a' } }
  )
  act(() => result.current.reload())
  await waitFor(() => expect(result.current.data).toBe('a'))

  rerender({ id: 'b' })
  await waitFor(() => expect(result.current.data).toBe('b'))
  rerender({ id: 'a' })
  expect(result.current.data).toBe('a')
  expect(load.mock.calls).toEqual([['a'], ['b']])
})

it('a hook that did not read shows what another hook read under the same key', async () => {
  const load = vi.fn(async () => 'shared')
  const badge = renderHook(() => useRemote('test:shared', 'empty', load, true))
  const page = renderHook(() => useRemote('test:shared', 'empty', load, true))
  act(() => page.result.current.reload())
  await waitFor(() => expect(badge.result.current.data).toBe('shared'))
  expect(load).toHaveBeenCalledTimes(1)
})

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

it('a key that changes while loading leaves no spinner behind', async () => {
  const slow = deferred<string>()
  const load = vi.fn((id: string) => (id === 'a' ? slow.promise : Promise.resolve('b')))
  const { result, rerender } = renderHook(
    ({ id }) => useRemote(`test:stale:${id}`, '', () => load(id), true),
    { initialProps: { id: 'b' } }
  )
  act(() => result.current.reload())
  await waitFor(() => expect(result.current.data).toBe('b'))

  rerender({ id: 'a' })
  expect(result.current.loading).toBe(true)
  // Back to a key memory already has while 'a' is still in flight: nothing to read, so nothing may spin.
  rerender({ id: 'b' })
  expect(result.current.data).toBe('b')
  expect(result.current.loading).toBe(false)

  slow.resolve('a')
  await act(async () => {
    await slow.promise
  })
  rerender({ id: 'a' })
  expect(result.current.data).toBe('a')
  expect(result.current.loading).toBe(false)
  expect(load.mock.calls).toEqual([['b'], ['a']])
})

it('two reloads in a row share one request', async () => {
  const slow = deferred<string>()
  const load = vi.fn(() => slow.promise)
  const { result } = renderHook(() => useRemote('test:join', '', load, true))
  act(() => result.current.reload())
  act(() => result.current.reload())
  expect(load).toHaveBeenCalledTimes(1)
  slow.resolve('once')
  await waitFor(() => expect(result.current.data).toBe('once'))
  expect(result.current.loading).toBe(false)
})

it('remembers when a key last settled', async () => {
  const load = vi.fn(async () => 'x')
  const { result } = renderHook(() => useRemote('test:when', '', load, true))
  expect(result.current.updatedAt).toBeNull()
  act(() => result.current.reload())
  await waitFor(() => expect(result.current.data).toBe('x'))
  expect(result.current.updatedAt).not.toBeNull()
})

it('a hook on another key does not re-render when this one settles', async () => {
  const renders = vi.fn()
  const other = renderHook(() => {
    renders()
    return useRemote('test:other', '', async () => 'never', true)
  })
  const before = renders.mock.calls.length
  const page = renderHook(() => useRemote('test:mine', '', async () => 'mine', true))
  act(() => page.result.current.reload())
  await waitFor(() => expect(page.result.current.data).toBe('mine'))
  expect(renders.mock.calls.length).toBe(before)
  expect(other.result.current.data).toBe('')
})

it('patch changes what memory holds under the key, for every hook on it, without reading again', async () => {
  const none: number[] = []
  const load = vi.fn(async () => [1, 2, 3])
  const page = renderHook(() => useRemote('test:patch', none, load, true))
  const badge = renderHook(() => useRemote('test:patch', none, load, true))
  act(() => page.result.current.reload())
  await waitFor(() => expect(page.result.current.data).toEqual([1, 2, 3]))

  act(() => page.result.current.patch((rows) => rows.filter((n) => n !== 2)))
  expect(page.result.current.data).toEqual([1, 3])
  expect(badge.result.current.data).toEqual([1, 3])
  expect(page.result.current.loading).toBe(false)
  expect(load).toHaveBeenCalledTimes(1)
})

it('patch before anything was read changes nothing', () => {
  const none: number[] = []
  const { result } = renderHook(() => useRemote('test:patch-empty', none, async () => [1], true))
  act(() => result.current.patch((rows) => [...rows, 9]))
  expect(result.current.data).toEqual([])
  expect(result.current.idle).toBe(true)
})

it('a hook that already settled adopts what another hook re-reads under the same key', async () => {
  let value = 'old'
  const load = vi.fn(async () => value)
  const first = renderHook(() => useRemote('test:shared', '', load, true))
  act(() => first.result.current.reload())
  await waitFor(() => expect(first.result.current.data).toBe('old'))

  value = 'new'
  const second = renderHook(() => useRemote('test:shared', '', load, true))
  expect(second.result.current.data).toBe('old')
  act(() => second.result.current.reload())
  await waitFor(() => expect(second.result.current.data).toBe('new'))
  expect(first.result.current.data).toBe('new')
  expect(load).toHaveBeenCalledTimes(2)
})

it('patchRemote replaces what a settled hook shows and leaves unknown keys alone', async () => {
  const { result } = renderHook(() =>
    useRemote('test:patch-remote', 'empty', async () => 'first', true)
  )
  act(() => result.current.reload())
  await waitFor(() => expect(result.current.data).toBe('first'))
  act(() => patchRemote<string>('test:patch-remote', (current) => `${current}+patched`))
  await waitFor(() => expect(result.current.data).toBe('first+patched'))
  act(() => patchRemote<string>('test:never', () => 'x'))
  expect(result.current.data).toBe('first+patched')
  expect(result.current.loading).toBe(false)
})
