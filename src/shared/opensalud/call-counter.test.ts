import { describe, expect, it } from 'vitest'
import { AUTO_READ_CEILING, BUDGET_PER_MINUTE, createCallCounter } from './call-counter'

describe('createCallCounter', () => {
  it('counts the calls of the last window and forgets older ones', () => {
    const counter = createCallCounter(60_000)
    counter.record(1_000)
    counter.record(2_000)
    counter.record(30_000)
    expect(counter.lastMinute(30_000)).toBe(3)
    expect(counter.lastMinute(62_500)).toBe(1)
    expect(counter.lastMinute(90_000)).toBe(0)
  })
  it('the ceiling for automatic reads is below the budget', () => {
    expect(AUTO_READ_CEILING).toBeLessThan(BUDGET_PER_MINUTE)
    expect(BUDGET_PER_MINUTE).toBe(400)
  })
})
