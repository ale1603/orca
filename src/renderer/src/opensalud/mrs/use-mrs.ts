import { useMemo } from 'react'
import { useAppStore } from '@/store/index'
import { getRepoExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { splitGitRemoteKey } from '../../../../shared/git/remotes/git-remote-identity'
import type { GitLabWorkItem } from '../../../../shared/gitlab/gitlab-types'
import { mrLocator } from '../../../../shared/opensalud/mrs/mrs-rules'
import type { MrLocator } from '../../../../shared/opensalud/mrs/mrs-types'
import type { ReviewTask } from '../../../../shared/opensalud/mrs/review-types'
import { workItemOf } from '../../../../shared/opensalud/mrs/review-work-item'
import type { Repo } from '../../../../shared/repository/repo-types'

/** The Orca repo whose remote is this GitLab project (host and path, case aside); undefined when it is not added. */
function repoOf(repos: readonly Repo[], at: MrLocator): Repo | undefined {
  const host = at.host.replace(/:\d+$/, '').toLowerCase()
  const path = at.projectPath.toLowerCase()
  return repos.find((repo) => {
    const key = splitGitRemoteKey(repo.gitRemoteIdentity?.canonicalKey, (name) => name)
    return key !== null && key.host === host && key.tail === path
  })
}

/**
 * The board's MRs as Orca work items (dialog, Files, Review with AI) for the repos added to Orca, by url.
 * No GitLab read: the board already carries every field the dialog needs.
 */
export function useMrs(tasks: ReviewTask[]): Map<string, GitLabWorkItem> {
  const repos = useAppStore((s) => s.repos)
  return useMemo(() => {
    const byUrl = new Map<string, GitLabWorkItem>()
    for (const mr of tasks.flatMap((task) => task.mrs)) {
      const at = mrLocator(mr.url)
      const repo = at ? repoOf(repos, at) : undefined
      const item = repo ? workItemOf(mr, repo.id) : null
      if (repo && item) {
        byUrl.set(mr.url, { ...item, repoHostId: getRepoExecutionHostId(repo) })
      }
    }
    return byUrl
  }, [tasks, repos])
}
