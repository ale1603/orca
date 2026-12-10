import { describe, expect, it } from 'vitest'
import { parseUnifiedDiff } from './review-diff'
import { isOutdated, placeDrafts, positionFor, toGitLabPosition } from './review-rules'
import type { DraftNote } from './review-types'

const refs = { baseSha: 'b'.repeat(40), startSha: 's'.repeat(40), headSha: 'h'.repeat(40) }

describe('positionFor', () => {
  it('always names both paths, falling back to the new one', () => {
    expect(positionFor({ path: 'a.ts' }, refs, { oldLine: null, newLine: 3 })).toEqual({
      ...refs,
      oldPath: 'a.ts',
      newPath: 'a.ts',
      oldLine: null,
      newLine: 3
    })
    expect(
      positionFor({ path: 'new.ts', oldPath: 'old.ts' }, refs, { oldLine: 2, newLine: 2 })
    ).toMatchObject({ oldPath: 'old.ts', newPath: 'new.ts', oldLine: 2, newLine: 2 })
  })
})

const draft = (
  id: number,
  newPath: string,
  oldLine: number | null,
  newLine: number | null
): DraftNote => ({
  id,
  note: `n${id}`,
  position: { oldPath: newPath, newPath, oldLine, newLine, headSha: refs.headSha }
})

describe('placeDrafts', () => {
  const files = [{ path: 'a.ts', lines: parseUnifiedDiff('@@ -1,2 +1,2 @@\n a\n-b\n+c') }]
  // line indexes: 0 hunk, 1 context a (1/1), 2 del b (2/-), 3 add c (-/2)
  it('puts a draft on the line it was written for, by side', () => {
    const placed = placeDrafts(
      [draft(1, 'a.ts', null, 2), draft(2, 'a.ts', 2, null), draft(3, 'a.ts', 1, 1)],
      files
    )
    expect(placed.at('a.ts', 3).map((d) => d.id)).toEqual([1])
    expect(placed.at('a.ts', 2).map((d) => d.id)).toEqual([2])
    expect(placed.at('a.ts', 1).map((d) => d.id)).toEqual([3])
    expect(placed.unplaced).toEqual([])
  })
  it('does not confuse a new line number with the same old line number', () => {
    const placed = placeDrafts([draft(1, 'a.ts', null, 2)], files)
    expect(placed.at('a.ts', 2)).toEqual([])
  })
  it('keeps general drafts and drafts of missing files or lines in the loose list', () => {
    const general: DraftNote = { id: 4, note: 'general', position: null }
    const placed = placeDrafts(
      [general, draft(5, 'gone.ts', null, 1), draft(6, 'a.ts', null, 99)],
      files
    )
    expect(placed.unplaced.map((d) => d.id)).toEqual([4, 5, 6])
  })
})

describe('isOutdated', () => {
  it('is true only for a line draft written against another head', () => {
    expect(isOutdated(draft(1, 'a.ts', null, 1), refs.headSha)).toBe(false)
    expect(isOutdated(draft(1, 'a.ts', null, 1), 'x'.repeat(40))).toBe(true)
    expect(isOutdated({ id: 2, note: 'g', position: null }, 'x'.repeat(40))).toBe(false)
  })
})

describe('review findings', () => {
  const files = [{ path: 'a.ts', lines: parseUnifiedDiff('@@ -1,2 +1,2 @@\n a\n-b\n+c') }]
  const other = 'x'.repeat(40)

  it('does not show a draft written against another version under whatever code is now on that line', () => {
    const placed = placeDrafts([draft(1, 'a.ts', null, 2)], files, other)
    expect(placed.at('a.ts', 3)).toEqual([])
    expect(placed.unplaced.map((d) => d.id)).toEqual([1])
  })
  it('places drafts normally when they match the current head, or the head is not known yet', () => {
    expect(
      placeDrafts([draft(1, 'a.ts', null, 2)], files, refs.headSha).at('a.ts', 3)
    ).toHaveLength(1)
    expect(placeDrafts([draft(1, 'a.ts', null, 2)], files, '').at('a.ts', 3)).toHaveLength(1)
  })
  it('keeps a draft with a file but no line out of the diff', () => {
    const fileLevel: DraftNote = {
      id: 7,
      note: 'file',
      position: {
        oldPath: 'a.ts',
        newPath: 'a.ts',
        oldLine: null,
        newLine: null,
        headSha: refs.headSha
      }
    }
    const placed = placeDrafts([fileLevel], files, refs.headSha)
    expect(placed.at('a.ts', 0)).toEqual([])
    expect(placed.unplaced.map((d) => d.id)).toEqual([7])
  })
  it('counts the drafts under each file', () => {
    const placed = placeDrafts(
      [draft(1, 'a.ts', null, 2), draft(2, 'a.ts', 2, null), draft(3, 'gone.ts', null, 1)],
      files,
      refs.headSha
    )
    expect(placed.count('a.ts')).toBe(2)
    expect(placed.count('b.ts')).toBe(0)
  })
  it('turns a position into the body GitLab wants: only the lines that exist', () => {
    const base = { ...refs, oldPath: 'o.ts', newPath: 'n.ts' }
    expect(toGitLabPosition({ ...base, oldLine: null, newLine: 5 })).toEqual({
      position_type: 'text',
      base_sha: refs.baseSha,
      start_sha: refs.startSha,
      head_sha: refs.headSha,
      old_path: 'o.ts',
      new_path: 'n.ts',
      new_line: 5
    })
    const deleted = toGitLabPosition({ ...base, oldLine: 4, newLine: null })
    expect(deleted).toMatchObject({ old_line: 4 })
    expect(deleted).not.toHaveProperty('new_line')
    expect(toGitLabPosition({ ...base, oldLine: 4, newLine: 5 })).toMatchObject({
      old_line: 4,
      new_line: 5
    })
  })
})
