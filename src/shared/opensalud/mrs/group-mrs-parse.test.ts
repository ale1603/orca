import { describe, expect, it } from 'vitest'
import { GROUP_MRS_PAGE } from './group-mrs.fixture'
import {
  gidNumber,
  gitlabJobUrl,
  gitlabPipelineUrl,
  parseGroupMr,
  parseGroupMrs,
  repoOf
} from './group-mrs-parse'

describe('parseGroupMrs', () => {
  const page = parseGroupMrs(GROUP_MRS_PAGE.data)

  it('turns gids into numbers and statuses into lowercase', () => {
    const [first] = page.mrs
    expect(first.projectId).toBe(11)
    expect(first.iid).toBe(1077)
    expect(first.headPipeline?.id).toBe(29939)
    expect(first.headPipeline?.status).toBe('manual')
    expect(first.headPipeline?.jobs.map((job) => [job.id, job.name, job.status])).toEqual([
      [67079, 'validar-tarea-para-mergear', 'manual'],
      [67078, 'desplegar-en-dev', 'failed'],
      [67076, 'probar-tarea-en-desarrollo', 'success']
    ])
    expect(first.detailedMergeStatus).toBe('unchecked')
  })

  it('reads the people and the flags of each MR', () => {
    const [first, draft, bare] = page.mrs
    expect(first.author).toBe('dev0')
    expect(first.reviewers).toEqual([{ id: 53, username: 'rev0' }])
    expect(first.approvedBy).toEqual(['appr0'])
    expect(first.assignees).toEqual(['dev0'])
    expect(first.labels).toEqual(['QA: tester'])
    expect(first.diffHeadSha).toBe('a1b2c3d4e5f60718293a4b5c6d7e8f9012345678')
    expect(first.headPipeline?.jobs.map((job) => [job.allowFailure, job.manual])).toEqual([
      [false, true],
      [false, false],
      [true, true]
    ])
    expect(draft.draft).toBe(true)
    expect(draft.detailedMergeStatus).toBe('draft_status')
    expect(bare.headPipeline).toBeNull()
    expect(bare.projectPath).toBe('grp/legacy')
    expect(bare.sourceBranch).toBe('features/42-x')
    expect(bare.targetBranch).toBe('development')
    expect(bare.url).toBe('https://gitlab.example.com/grp/legacy/-/merge_requests/453')
  })

  it('says where the next page starts', () => {
    expect(page.hasNextPage).toBe(true)
    expect(page.endCursor).toBe('eyJpZCI6IjE1NzcifQ')
    expect(parseGroupMrs({})).toEqual({ mrs: [], hasNextPage: false, endCursor: null })
    expect(parseGroupMrs(undefined).mrs).toEqual([])
  })

  it('drops a node without iid or project and reads nothing from a non-object', () => {
    expect(parseGroupMr({ iid: '5' })).toBeNull()
    expect(parseGroupMr({ project: { id: 'gid://gitlab/Project/1', fullPath: 'g/p' } })).toBeNull()
    expect(parseGroupMr(null)).toBeNull()
    const [only] = parseGroupMrs({
      group: {
        mergeRequests: { nodes: [{ iid: 'x' }, GROUP_MRS_PAGE.data.group.mergeRequests.nodes[2]] }
      }
    }).mrs
    expect(only.iid).toBe(453)
  })

  it('reads an empty sha when the MR carries none', () => {
    const minimal = parseGroupMr({
      iid: '1',
      project: { id: 'gid://gitlab/Project/1', fullPath: 'g/p' }
    })
    expect(minimal?.diffHeadSha).toBe('')
    expect(minimal?.headPipeline).toBeNull()
  })
})

describe('gidNumber, repoOf and the fixed GitLab urls', () => {
  it('keeps the trailing number of a gid and 0 for anything else', () => {
    expect(gidNumber('gid://gitlab/Ci::Build/67685')).toBe(67685)
    expect(gidNumber('gid://gitlab/Project/12')).toBe(12)
    expect(gidNumber('')).toBe(0)
    expect(gidNumber(undefined)).toBe(0)
    expect(gidNumber('gid://gitlab/Project/x')).toBe(0)
  })

  it('names a project by its last path segment', () => {
    expect(repoOf('grp/microservices/notifications_api')).toBe('notifications_api')
    expect(repoOf('grp/dashboard')).toBe('dashboard')
    expect(repoOf('')).toBe('')
  })

  it('builds job and pipeline urls from the host, the project path and the id', () => {
    expect(gitlabJobUrl('gitlab.example.com', 'grp/dashboard', 67685)).toBe(
      'https://gitlab.example.com/grp/dashboard/-/jobs/67685'
    )
    expect(gitlabPipelineUrl('gitlab.example.com', 'grp/epics', 29830)).toBe(
      'https://gitlab.example.com/grp/epics/-/pipelines/29830'
    )
  })
})
