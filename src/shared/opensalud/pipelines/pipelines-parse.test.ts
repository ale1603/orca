import { describe, expect, it } from 'vitest'
import {
  isRefName,
  parseJobAction,
  parseJobRef,
  parseListQuery,
  parsePipelineAction,
  parsePipelineRef,
  parseProjectRef
} from './pipelines-parse'

const allowed = [10, 20]

describe('parseListQuery', () => {
  it('accepts an allowed project, a scope and a plain ref', () => {
    expect(parseListQuery({ projectId: 10, scope: 'tags', ref: 'rb/102026' }, allowed)).toEqual({
      projectId: 10,
      scope: 'tags',
      ref: 'rb/102026'
    })
  })
  it('defaults scope and ref', () => {
    expect(parseListQuery({ projectId: 20 }, allowed)).toEqual({
      projectId: 20,
      scope: 'all',
      ref: ''
    })
  })
  it('rejects a project outside the allowed list', () => {
    expect(() => parseListQuery({ projectId: 99 }, allowed)).toThrow('Invalid project')
  })
  it('rejects a project that is not an integer', () => {
    expect(() => parseListQuery({ projectId: '10; rm' }, allowed)).toThrow('Invalid project')
    expect(() => parseListQuery({ projectId: 10.5 }, allowed)).toThrow('Invalid project')
  })
  it('accepts the merge_requests scope', () => {
    expect(parseListQuery({ projectId: 10, scope: 'merge_requests' }, allowed).scope).toBe(
      'merge_requests'
    )
  })
  it('rejects an unknown scope', () => {
    expect(() => parseListQuery({ projectId: 10, scope: 'all&x=1' }, allowed)).toThrow(
      'Invalid scope'
    )
  })
  it.each(['-x', 'a b', 'a?b', 'a..b', 'a&b', 'x'.repeat(201)])('rejects the ref %j', (ref) => {
    expect(() => parseListQuery({ projectId: 10, ref }, allowed)).toThrow('Invalid ref')
  })
})

describe('refs and actions', () => {
  it('parses a job ref', () => {
    expect(parseJobRef({ projectId: 10, jobId: 5 }, allowed)).toEqual({ projectId: 10, jobId: 5 })
  })
  it('rejects bad job ids', () => {
    for (const jobId of [0, -1, 1.5, '5x', null, undefined]) {
      expect(() => parseJobRef({ projectId: 10, jobId }, allowed)).toThrow('Invalid job')
    }
  })
  it('parses a pipeline ref and rejects bad ids', () => {
    expect(parsePipelineRef({ projectId: 20, pipelineId: 7 }, allowed)).toEqual({
      projectId: 20,
      pipelineId: 7
    })
    expect(() => parsePipelineRef({ projectId: 20, pipelineId: 0 }, allowed)).toThrow(
      'Invalid pipeline'
    )
  })
  it('accepts only play, retry and cancel for a job', () => {
    for (const kind of ['play', 'retry', 'cancel'] as const) {
      expect(parseJobAction({ projectId: 10, jobId: 1, kind }, allowed).kind).toBe(kind)
    }
    expect(() => parseJobAction({ projectId: 10, jobId: 1, kind: 'erase' }, allowed)).toThrow(
      'Invalid action'
    )
  })
  it('accepts only retry and cancel for a pipeline, and checks the project first', () => {
    expect(parsePipelineAction({ projectId: 10, pipelineId: 1, kind: 'retry' }, allowed).kind).toBe(
      'retry'
    )
    expect(() =>
      parsePipelineAction({ projectId: 10, pipelineId: 1, kind: 'play' }, allowed)
    ).toThrow('Invalid action')
    expect(() =>
      parsePipelineAction({ projectId: 11, pipelineId: 1, kind: 'retry' }, allowed)
    ).toThrow('Invalid project')
  })
  it('rejects input that is not an object', () => {
    expect(() => parseJobRef('x', allowed)).toThrow('Invalid project')
    expect(() => parseJobRef(null, allowed)).toThrow('Invalid project')
  })
})

describe('parseProjectRef', () => {
  it('accepts an allowed project', () => {
    expect(parseProjectRef({ projectId: 10 }, allowed)).toEqual({ projectId: 10 })
  })
  it('rejects the rest', () => {
    expect(() => parseProjectRef({ projectId: 99 }, allowed)).toThrow('Invalid project')
    expect(() => parseProjectRef(undefined, allowed)).toThrow('Invalid project')
  })
})

describe('isRefName', () => {
  it('accepts branch and tag names and refuses anything that could alter a URL', () => {
    expect(isRefName('development')).toBe(true)
    expect(isRefName('rb/102026')).toBe(true)
    expect(isRefName('-x')).toBe(false)
    expect(isRefName('a b')).toBe(false)
    expect(isRefName('a..b')).toBe(false)
    expect(isRefName('')).toBe(false)
  })
})

describe('review findings', () => {
  it('checks the project of a job ref and of a pipeline ref', () => {
    expect(() => parseJobRef({ projectId: 99, jobId: 5 }, allowed)).toThrow('Invalid project')
    expect(() => parsePipelineRef({ projectId: 99, pipelineId: 5 }, allowed)).toThrow(
      'Invalid project'
    )
  })
  it('rejects ids too big to be written back as plain digits', () => {
    expect(() => parseJobRef({ projectId: 10, jobId: 1e21 }, allowed)).toThrow('Invalid job')
  })
  it.each(['.x', '/x', 5])('rejects the ref %j', (ref) => {
    expect(() => parseListQuery({ projectId: 10, ref }, allowed)).toThrow('Invalid ref')
  })
})
