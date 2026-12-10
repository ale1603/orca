import { describe, expect, it } from 'vitest'
import { relativeTime, relativeTimeMs } from './relative-time'

const NOW = Date.parse('2026-11-27T12:00:00Z')

describe('relativeTime', () => {
  it('uses days, hours and minutes in that order of size', () => {
    expect(relativeTime('2026-11-24T12:00:00Z', 'en', NOW)).toBe('3 days ago')
    expect(relativeTime('2026-11-27T09:00:00Z', 'en', NOW)).toBe('3 hr. ago')
    expect(relativeTime('2026-11-27T11:55:00Z', 'en', NOW)).toBe('5 min. ago')
  })
  it('never says zero minutes or a time in the future', () => {
    expect(relativeTime('2026-11-27T11:59:50Z', 'en', NOW)).toBe('1 min. ago')
    expect(relativeTime('2026-11-27T12:30:00Z', 'en', NOW)).toBe('1 min. ago')
  })
  it('is empty without a readable date', () => {
    expect(relativeTime(null, 'en', NOW)).toBe('')
    expect(relativeTime('not a date', 'en', NOW)).toBe('')
  })
})

describe('relativeTimeMs', () => {
  it('says seconds under a minute and "now" for the first moments', () => {
    expect(relativeTimeMs(NOW - 30_000, 'en', NOW)).toBe('30 sec. ago')
    expect(relativeTimeMs(NOW, 'en', NOW)).toBe('now')
  })
  it('uses the same coarse units as relativeTime above a minute', () => {
    expect(relativeTimeMs(NOW - 5 * 60_000, 'en', NOW)).toBe('5 min. ago')
    expect(relativeTimeMs(NOW - 3 * 3_600_000, 'en', NOW)).toBe('3 hr. ago')
  })
})
