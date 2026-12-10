import { describe, expect, it } from 'vitest'
import type { ReviewMr } from './review-types'
import { workItemOf } from './review-work-item'

const mr: ReviewMr = {
  projectId: 2,
  iid: 14,
  repo: 'api',
  title: 'Draft: fix',
  description: '',
  branch: 'features/14-fix',
  targetBranch: 'development',
  labels: ['bug'],
  draft: true,
  url: 'https://gitlab.example.com/grp/sub/api/-/merge_requests/14',
  author: 'ana',
  reviewer: null,
  reviewerId: null,
  approvedBy: [],
  createdAt: '2026-12-01T09:00:00Z',
  updatedAt: '2026-12-02T09:00:00Z',
  gate: 'sin-probar'
}

describe('workItemOf', () => {
  it('builds what the MR dialog and the review launcher read, with the project behind the url', () => {
    expect(workItemOf(mr, 'repo-1')).toEqual({
      id: 'gitlab-mr-repo-1-14',
      type: 'mr',
      number: 14,
      title: 'Draft: fix',
      state: 'draft',
      url: 'https://gitlab.example.com/grp/sub/api/-/merge_requests/14',
      labels: ['bug'],
      updatedAt: '2026-12-02T09:00:00Z',
      author: 'ana',
      branchName: 'features/14-fix',
      baseRefName: 'development',
      repoId: 'repo-1',
      projectRef: { host: 'gitlab.example.com', path: 'grp/sub/api' }
    })
    expect(workItemOf({ ...mr, draft: false, author: '' }, 'r')).toMatchObject({
      state: 'opened',
      author: null
    })
  })

  it('is null for a url that is not a merge request', () => {
    expect(
      workItemOf({ ...mr, url: 'https://gitlab.example.com/grp/api/-/issues/3' }, 'r')
    ).toBeNull()
  })
})
