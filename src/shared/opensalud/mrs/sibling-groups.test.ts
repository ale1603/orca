import { describe, expect, it } from 'vitest'
import { siblingGroups } from './sibling-groups'

const mr = (repo: string, iid: number, description = '') => ({
  repo,
  iid,
  url: `https://x/grp/${repo}/-/merge_requests/${iid}`,
  description
})

describe('siblingGroups', () => {
  it('joins MRs that cite each other, in either direction and transitively, keeping input order', () => {
    const a = mr('launcher', 1, 'hermana: api!2')
    const b = mr('api', 2)
    const c = mr('web', 3, `ver ${b.url}`)
    const d = mr('users', 4)
    expect(siblingGroups([a, b, c, d]).map((group) => group.map((item) => item.iid))).toEqual([
      [1, 2, 3],
      [4]
    ])
  })

  it('does not mistake !22 for !2, a longer repo name, or a longer url', () => {
    const near = mr('api', 22)
    const both = mr('launcher', 9, `api!2 and ${mr('api', 2).url}`)
    expect(siblingGroups([near, both]).map((group) => group.length)).toEqual([1, 1])
    const glued = mr('launcher', 7, 'myapi!22')
    expect(siblingGroups([near, glued]).map((group) => group.length)).toEqual([1, 1])
  })

  it('does not read a citation of !22 or of its url as a citation of the existing !2', () => {
    const existing = mr('api', 2)
    const byRef = mr('launcher', 9, 'ver api!22')
    const byUrl = mr('launcher', 8, `ver ${mr('api', 22).url}`)
    expect(siblingGroups([existing, byRef]).map((group) => group.length)).toEqual([1, 1])
    expect(siblingGroups([existing, byUrl]).map((group) => group.length)).toEqual([1, 1])
  })

  it('groups nothing for an MR that cites itself, nothing at all, or a missing MR', () => {
    expect(siblingGroups([mr('launcher', 7, 'launcher!7')]).map((group) => group.length)).toEqual([
      1
    ])
    expect(siblingGroups([mr('launcher', 7, 'api!99')]).map((group) => group.length)).toEqual([1])
    expect(siblingGroups([])).toEqual([])
  })
})
