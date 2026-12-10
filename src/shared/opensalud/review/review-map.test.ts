import { describe, expect, it } from 'vitest'
import { toDraft } from './review-map'

describe('toDraft', () => {
  it('reads an inline draft as GitLab sends it', () => {
    expect(
      toDraft({
        id: 4203,
        note: 'text',
        position: {
          old_path: null,
          new_path: 'src/a.ts',
          old_line: null,
          new_line: 89,
          head_sha: 'h'.repeat(40)
        }
      })
    ).toEqual({
      id: 4203,
      note: 'text',
      position: {
        oldPath: null,
        newPath: 'src/a.ts',
        oldLine: null,
        newLine: 89,
        headSha: 'h'.repeat(40)
      }
    })
  })
  it('reads a general draft', () => {
    expect(toDraft({ id: 1, note: 'hi', position: null })).toEqual({
      id: 1,
      note: 'hi',
      position: null
    })
  })
  it('is null without an id or for something that is not an object', () => {
    expect(toDraft({ note: 'x' })).toBeNull()
    expect(toDraft('x')).toBeNull()
    expect(toDraft(null)).toBeNull()
  })
  it('turns a position without a path into a general draft', () => {
    expect(toDraft({ id: 2, note: 'x', position: { new_line: 3 } })?.position).toBeNull()
  })
})
