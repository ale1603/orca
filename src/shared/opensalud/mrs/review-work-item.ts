import type { GitLabWorkItem } from '../../gitlab/gitlab-types'
import { mrLocator } from './mrs-rules'
import type { ReviewMr } from './review-types'

/**
 * What Orca's MR dialog (Approve, Files, merge) and «Review with AI» read, built from the board row and the Orca repo
 * that holds the project: no GitLab read. `isCrossRepository` stays unset: the group list says nothing about forks and the team uses none.
 */
export function workItemOf(mr: ReviewMr, repoId: string): GitLabWorkItem | null {
  const at = mrLocator(mr.url)
  if (!at) {
    return null
  }
  return {
    // Orca's own fallback id when the global MR id is unknown.
    id: `gitlab-mr-${repoId}-${mr.iid}`,
    type: 'mr',
    number: mr.iid,
    title: mr.title,
    state: mr.draft ? 'draft' : 'opened',
    url: mr.url,
    labels: mr.labels,
    updatedAt: mr.updatedAt,
    author: mr.author || null,
    branchName: mr.branch,
    baseRefName: mr.targetBranch,
    repoId,
    projectRef: { host: at.host, path: at.projectPath }
  }
}
