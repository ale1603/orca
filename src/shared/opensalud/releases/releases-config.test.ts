import { describe, expect, it } from 'vitest'
import { parseOpenSaludConfig } from '../opensalud-config'
import { parseReleasesConfig } from './releases-config'

describe('parseReleasesConfig', () => {
  it('fills the pattern and the branch with their defaults', () => {
    expect(parseReleasesConfig({ publishJob: 'publish' })).toEqual({
      publishJob: 'publish',
      tagPattern: '^\\d{4}\\.\\d{2}\\.\\d+$',
      branch: 'development'
    })
  })
  it('keeps custom values', () => {
    expect(parseReleasesConfig({ publishJob: 'p', tagPattern: '^v\\d+$', branch: 'main' })).toEqual(
      { publishJob: 'p', tagPattern: '^v\\d+$', branch: 'main' }
    )
  })
  it('is null without a usable publish job', () => {
    expect(parseReleasesConfig(undefined)).toBeNull()
    expect(parseReleasesConfig('x')).toBeNull()
    expect(parseReleasesConfig({})).toBeNull()
    expect(parseReleasesConfig({ publishJob: '  ' })).toBeNull()
    expect(parseReleasesConfig({ publishJob: 5 })).toBeNull()
  })
  it('is null for a pattern that is not a regular expression', () => {
    expect(parseReleasesConfig({ publishJob: 'p', tagPattern: '(' })).toBeNull()
    expect(parseReleasesConfig({ publishJob: 'p', tagPattern: 7 })).toBeNull()
  })
  it.each(['-x', 'a b', 'a..b', 'a?b'])('is null for the branch %j', (branch) => {
    expect(parseReleasesConfig({ publishJob: 'p', branch })).toBeNull()
  })
})

describe('the releases block in the whole file', () => {
  it('is absent until the user writes it', () => {
    expect(parseOpenSaludConfig('{}').releases).toBeNull()
  })
  it('is read from the file', () => {
    expect(parseOpenSaludConfig('{"releases":{"publishJob":"p"}}').releases?.publishJob).toBe('p')
  })
})
