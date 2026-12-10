const SECOND = 1_000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

function coarse(elapsed: number, format: Intl.RelativeTimeFormat): string | null {
  if (elapsed >= DAY) {
    return format.format(-Math.round(elapsed / DAY), 'day')
  }
  if (elapsed >= HOUR) {
    return format.format(-Math.round(elapsed / HOUR), 'hour')
  }
  if (elapsed >= MINUTE) {
    return format.format(-Math.round(elapsed / MINUTE), 'minute')
  }
  return null
}

/** "5 min ago", "2 h ago", "3 d ago"; empty for a missing or unreadable date; never under a minute. */
export function relativeTime(iso: string | null, locale: string, now: number): string {
  const then = iso ? Date.parse(iso) : Number.NaN
  if (Number.isNaN(then)) {
    return ''
  }
  const elapsed = Math.max(0, now - then)
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' })
  return coarse(elapsed, format) ?? format.format(-1, 'minute')
}

/** Like `relativeTime` for a timestamp in ms, with seconds under a minute ("30 sec. ago", "now"): for «updated …» after a reload. */
export function relativeTimeMs(then: number, locale: string, now: number): string {
  const elapsed = Math.max(0, now - then)
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' })
  return coarse(elapsed, format) ?? format.format(-Math.round(elapsed / SECOND), 'second')
}
