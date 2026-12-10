import { describe, expect, it } from 'vitest'
import { joinPages, nextPage } from './json-read'

describe('joinPages', () => {
  it('stops at the first short page and is not truncated', () => {
    expect(joinPages([[{ a: 1 }, { a: 2 }], [{ a: 3 }], [{ a: 4 }]], 2)).toEqual({
      rows: [{ a: 1 }, { a: 2 }, { a: 3 }],
      truncated: false
    })
  })
  it('is truncated when every page is full', () => {
    expect(joinPages([[{ a: 1 }], [{ a: 2 }]], 1)).toEqual({
      rows: [{ a: 1 }, { a: 2 }],
      truncated: true
    })
  })
  it('keeps one short page as the whole list and drops entries that are not objects', () => {
    expect(joinPages([[{ a: 1 }, 'x', null]], 100)).toEqual({ rows: [{ a: 1 }], truncated: false })
  })
})

describe('nextPage', () => {
  it('follows the header that names the next page', () => {
    expect(nextPage('2', 1, 100, 100)).toBe(2)
    expect(nextPage('3', 2, 100, 100)).toBe(3)
  })
  it('stops when GitLab sends an empty header, a short page or no rows', () => {
    expect(nextPage('', 1, 100, 100)).toBeNull()
    expect(nextPage(undefined, 1, 40, 100)).toBeNull()
    expect(nextPage('2', 1, 0, 100)).toBeNull()
  })
  it('probes the next page when a proxy stripped the header after a full page', () => {
    expect(nextPage(undefined, 1, 100, 100)).toBe(2)
  })
  it('never skips pages: a header that is not page + 1 ends the list', () => {
    expect(nextPage('5', 1, 100, 100)).toBeNull()
  })
})
