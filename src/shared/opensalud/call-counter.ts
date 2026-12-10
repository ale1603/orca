/** Calls per minute the GitLab instance is assumed to allow; it sends no RateLimit headers, so OpenSalud counts its own. */
export const BUDGET_PER_MINUTE = 400
/** Above this many calls in the last minute, reads nobody asked for explicitly are skipped. */
export const AUTO_READ_CEILING = 300

export type CallBudget = { lastMinute: number; limit: number }

export type CallCounter = {
  record: (now?: number) => void
  lastMinute: (now?: number) => number
}

/** Timestamps of the calls made in the last `windowMs`; older ones are dropped as they age out. */
export function createCallCounter(windowMs = 60_000): CallCounter {
  const stamps: number[] = []
  const trim = (now: number): void => {
    while (stamps.length > 0 && now - stamps[0] >= windowMs) {
      stamps.shift()
    }
  }
  return {
    record(now = Date.now()) {
      trim(now)
      stamps.push(now)
    },
    lastMinute(now = Date.now()) {
      trim(now)
      return stamps.length
    }
  }
}
