import { describe, expect, it } from 'vitest'
import { normalizeGitLabHost } from './gitlab-host'

describe('normalizeGitLabHost', () => {
  it('accepts a bare host, a host with a port and a pasted URL', () => {
    expect(normalizeGitLabHost('gitlab.example.com')).toBe('gitlab.example.com')
    expect(normalizeGitLabHost('  GitLab.Example.com:8443 ')).toBe('gitlab.example.com:8443')
    expect(normalizeGitLabHost('https://gitlab.example.com/')).toBe('gitlab.example.com')
  })

  it('rejects anything glab could read as a flag, a path or a second argument', () => {
    for (const bad of [
      '',
      '-X',
      '--hostname',
      'gitlab.example.com/group',
      'a b',
      'git lab.com',
      'host:99999x',
      'gitlab..com'
    ]) {
      expect(normalizeGitLabHost(bad)).toBeNull()
    }
  })
})
