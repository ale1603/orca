import { describe, expect, it } from 'vitest'
import { parseDraftCreate, parseDraftRef, parseDraftUpdate } from './review-parse'

const HOST = 'gitlab.example.com'
const base = { host: HOST, projectPath: 'g/p', iid: 4 }
const sha = (c: string): string => c.repeat(40)
const position = {
  baseSha: sha('a'),
  startSha: sha('b'),
  headSha: sha('c'),
  oldPath: 'src/a.ts',
  newPath: 'src/a.ts',
  oldLine: null,
  newLine: 7
}

describe('parseDraftCreate', () => {
  it('accepts a general note', () => {
    expect(parseDraftCreate({ ...base, note: '  hi  ' }, HOST)).toEqual({
      projectPath: 'g/p',
      iid: 4,
      note: 'hi',
      position: null
    })
  })
  it('accepts a line note with one or both lines', () => {
    expect(parseDraftCreate({ ...base, note: 'x', position }, HOST).position).toEqual(position)
    const both = { ...position, oldLine: 6 }
    expect(parseDraftCreate({ ...base, note: 'x', position: both }, HOST).position).toEqual(both)
  })
  it.each(['', '   ', 5, undefined, 'x'.repeat(10_001)])('rejects the note %j', (note) => {
    expect(() => parseDraftCreate({ ...base, note }, HOST)).toThrow('Invalid note')
  })
  it('rejects a position that cannot be trusted', () => {
    const bad = (patch: Record<string, unknown>): unknown =>
      parseDraftCreate({ ...base, note: 'x', position: { ...position, ...patch } }, HOST)
    expect(() => bad({ headSha: 'xyz' })).toThrow('Invalid position')
    expect(() => bad({ baseSha: 'A'.repeat(40) })).toThrow('Invalid position')
    expect(() => bad({ newPath: '' })).toThrow('Invalid position')
    expect(() => bad({ newPath: 'a\nb' })).toThrow('Invalid position')
    expect(() => bad({ oldPath: 7 })).toThrow('Invalid position')
    expect(() => bad({ newLine: 0 })).toThrow('Invalid position')
    expect(() => bad({ newLine: 1.5 })).toThrow('Invalid position')
    expect(() => bad({ newLine: null, oldLine: null })).toThrow('Invalid position')
  })
  it('keeps the host and ref checks', () => {
    expect(() => parseDraftCreate({ ...base, host: 'x', note: 'y' }, HOST)).toThrow('Invalid host')
    expect(() => parseDraftCreate({ ...base, iid: 0, note: 'y' }, HOST)).toThrow('Invalid iid')
  })
})

describe('parseDraftUpdate and parseDraftRef', () => {
  it('read a draft id next to the MR ref', () => {
    expect(parseDraftRef({ ...base, draftId: 9 }, HOST)).toEqual({
      projectPath: 'g/p',
      iid: 4,
      draftId: 9
    })
    expect(parseDraftUpdate({ ...base, draftId: 9, note: ' new ' }, HOST).note).toBe('new')
  })
  it.each([0, -1, 1.5, '9', null, undefined])('reject the draft id %j', (draftId) => {
    expect(() => parseDraftRef({ ...base, draftId }, HOST)).toThrow('Invalid draft')
  })
  it('reject an empty update', () => {
    expect(() => parseDraftUpdate({ ...base, draftId: 9, note: ' ' }, HOST)).toThrow('Invalid note')
  })
})
