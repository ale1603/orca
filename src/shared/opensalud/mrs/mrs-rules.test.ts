import { describe, expect, it } from 'vitest'
import { approvedByMe, mrLocator, reviewable, reviewPrompt, isClosedState } from './mrs-rules'
import type { ReviewConfig } from './mrs-types'

describe('reviewable', () => {
  const url = 'https://g.es/a/b/-/merge_requests/5'
  it('needs an MR url and a branch in the same repository', () => {
    expect(reviewable({ url, branchName: 'feat/x' })).toBe(true)
    expect(reviewable({ url, branchName: 'feat/x', isCrossRepository: false })).toBe(true)
  })
  it('is false without a branch, from a fork, or for a non-MR url', () => {
    expect(reviewable({ url })).toBe(false)
    expect(reviewable({ url, branchName: '' })).toBe(false)
    expect(reviewable({ url, branchName: 'feat/x', isCrossRepository: true })).toBe(false)
    expect(reviewable({ url: 'https://g.es/a/b/-/issues/5', branchName: 'feat/x' })).toBe(false)
  })
})

describe('mrLocator', () => {
  it('reads host, project path and iid from an MR url', () => {
    expect(mrLocator('https://gitlab.example.es/Grupo/api/-/merge_requests/964')).toEqual({
      host: 'gitlab.example.es',
      projectPath: 'Grupo/api',
      iid: 964
    })
  })
  it('keeps subgroups in the project path', () => {
    expect(mrLocator('https://g.es/a/b/c/-/merge_requests/5?tab=x#note_1')?.projectPath).toBe(
      'a/b/c'
    )
  })
  it('is null for anything that is not an MR url', () => {
    expect(mrLocator('https://g.es/a/b/-/issues/5')).toBeNull()
    expect(mrLocator('https://g.es/a/b/-/merge_requests/')).toBeNull()
    expect(mrLocator('not a url')).toBeNull()
    expect(mrLocator('')).toBeNull()
  })
})

describe('approvedByMe', () => {
  it('finds my username among the approvers', () => {
    expect(approvedByMe([{ username: 'luis' }, { username: 'ana' }], 'ana')).toBe(true)
  })
  it('is false for an empty list, a missing username or an unknown me', () => {
    expect(approvedByMe([], 'ana')).toBe(false)
    expect(approvedByMe([{}, { username: null }], 'ana')).toBe(false)
    expect(approvedByMe([{ username: 'ana' }], null)).toBe(false)
  })
})

describe('reviewPrompt', () => {
  const config: ReviewConfig = {
    default: '/revisar-mr {iid}',
    byProject: { 'Grupo/api': '/mr-review-api {url}' }
  }
  const mr = { url: 'https://g.es/Grupo/api/-/merge_requests/9', iid: 9 }
  it('uses the project template', () => {
    expect(reviewPrompt(config, 'Grupo/api', mr)).toBe(
      '/mr-review-api https://g.es/Grupo/api/-/merge_requests/9'
    )
  })
  it('falls back to the default template', () => {
    expect(reviewPrompt(config, 'Grupo/otro', mr)).toBe('/revisar-mr 9')
  })
  it('replaces every placeholder, repeated or not', () => {
    expect(reviewPrompt({ default: '{iid} {url} {iid}', byProject: {} }, 'x', mr)).toBe(
      '9 https://g.es/Grupo/api/-/merge_requests/9 9'
    )
  })
})

describe('isClosedState', () => {
  it('is true only for states a person can no longer act on', () => {
    for (const state of ['closed', 'merged', 'locked']) {
      expect(isClosedState(state)).toBe(true)
    }
    for (const state of ['opened', 'draft', '']) {
      expect(isClosedState(state)).toBe(false)
    }
  })
})
