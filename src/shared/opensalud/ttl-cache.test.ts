import { describe, expect, it } from 'vitest'
import { createTtlCache } from './ttl-cache'

describe('createTtlCache', () => {
  it('serves a value within its ttl and forgets it afterwards', () => {
    const cache = createTtlCache()
    cache.set('h:projects/1/pipelines', [1, 2], 1_000)
    expect(cache.get<number[]>('h:projects/1/pipelines', 30_000, 20_000)).toEqual([1, 2])
    expect(cache.get<number[]>('h:projects/1/pipelines', 30_000, 31_000)).toBeUndefined()
  })
  it('keeps an immutable value forever and tells null from missing', () => {
    const cache = createTtlCache()
    cache.set('h:user', null, 0)
    expect(cache.get<string | null>('h:user', Number.POSITIVE_INFINITY, 10 ** 12)).toBeNull()
    expect(cache.get<string>('h:other', Number.POSITIVE_INFINITY, 0)).toBeUndefined()
  })
  it('drops the oldest entry past the limit', () => {
    const cache = createTtlCache(2)
    cache.set('a', 1, 0)
    cache.set('b', 2, 0)
    cache.set('c', 3, 0)
    expect(cache.size()).toBe(2)
    expect(cache.get<number>('a', 1_000, 0)).toBeUndefined()
    expect(cache.get<number>('c', 1_000, 0)).toBe(3)
  })
  it('invalidates every key under a prefix and says how many', () => {
    const cache = createTtlCache()
    cache.set('h:projects/67/merge_requests/3', 'mr', 0)
    cache.set('h:projects/67/pipelines', 'p', 0)
    cache.set('h:projects/12/pipelines', 'other', 0)
    expect(cache.invalidatePrefix('h:projects/67')).toBe(2)
    expect(cache.get<string>('h:projects/12/pipelines', 1_000, 0)).toBe('other')
    expect(cache.get<string>('h:projects/67/pipelines', 1_000, 0)).toBeUndefined()
  })
})
