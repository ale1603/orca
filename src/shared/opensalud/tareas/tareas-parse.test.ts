import { describe, expect, it } from 'vitest'
import { parseComment, parseDetailRef, parseTodoId } from './tareas-parse'

const HOST = 'gitlab.example.com'
const ref = { host: HOST, projectPath: 'g/sub/p', iid: 4 }

describe('parseDetailRef', () => {
  it('accepts the configured host and a plain project path', () => {
    expect(parseDetailRef(ref, HOST)).toEqual({ projectPath: 'g/sub/p', iid: 4 })
  })
  it('rejects any other host', () => {
    expect(() => parseDetailRef({ ...ref, host: 'evil.example.com' }, HOST)).toThrow('Invalid host')
    expect(() => parseDetailRef({ ...ref, host: undefined }, HOST)).toThrow('Invalid host')
  })
  it.each(['', '-x', 'a/../b', 'a b', 'a?b', 7])('rejects the project path %j', (projectPath) => {
    expect(() => parseDetailRef({ ...ref, projectPath }, HOST)).toThrow('Invalid project path')
  })
  it.each([0, -1, 1.5, '4', null])('rejects the iid %j', (iid) => {
    expect(() => parseDetailRef({ ...ref, iid }, HOST)).toThrow('Invalid iid')
  })
  it('rejects input that is not an object', () => {
    expect(() => parseDetailRef(null, HOST)).toThrow('Invalid host')
  })
})

describe('parseComment', () => {
  it('trims the body', () => {
    expect(parseComment({ ...ref, body: '  hi  ' }, HOST)).toEqual({
      projectPath: 'g/sub/p',
      iid: 4,
      body: 'hi'
    })
  })
  it('rejects an empty, blank, huge or non-text body', () => {
    for (const body of ['', '   ', 'x'.repeat(10_001), 5, undefined]) {
      expect(() => parseComment({ ...ref, body }, HOST)).toThrow('Invalid comment')
    }
  })
  it('keeps the host and ref checks', () => {
    expect(() => parseComment({ ...ref, host: 'x', body: 'hi' }, HOST)).toThrow('Invalid host')
  })
})

describe('parseTodoId', () => {
  it('accepts a positive integer', () => {
    expect(parseTodoId(55)).toBe(55)
  })
  it.each([0, -3, 1.5, '55', null, undefined])('rejects %j', (value) => {
    expect(() => parseTodoId(value)).toThrow('Invalid todo')
  })
})

describe('review findings', () => {
  it('accepts a comment of exactly the maximum length', () => {
    expect(parseComment({ ...ref, body: 'x'.repeat(10_000) }, HOST).body).toHaveLength(10_000)
  })
  it('rejects a project path longer than any real one', () => {
    expect(() => parseDetailRef({ ...ref, projectPath: 'a'.repeat(301) }, HOST)).toThrow(
      'Invalid project path'
    )
  })
})
