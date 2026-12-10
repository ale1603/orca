import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { launchWorkItemDirect } from '@/lib/workspace/creation/work-item/launch-work-item-direct'
import { getTaskPageRepoSourceContext } from '@/lib/work-items/task-repo-source-context'
import { useAppStore } from '@/store/index'
import type { GitLabWorkItem } from '../../../../shared/gitlab/gitlab-types'
import { mrLocator, reviewPrompt } from '../../../../shared/opensalud/mrs/mrs-rules'
import type { Repo } from '../../../../shared/repository/repo-types'
import type { WorkspaceLinkedItem } from '../../../../shared/worktree/types'

/** Worktree on the MR branch plus the project's review skill, sent to the agent as its first prompt. */
export async function launchReview(item: GitLabWorkItem, repo: Repo): Promise<void> {
  const at = mrLocator(item.url)
  if (!at || !item.branchName) {
    return
  }
  const { review } = await window.api.opensalud.config.get()
  const prompt = reviewPrompt(review, at.projectPath, { url: item.url, iid: at.iid })
  const linkedWorkItem: WorkspaceLinkedItem = {
    provider: 'gitlab',
    type: 'mr',
    number: item.number,
    title: item.title,
    url: item.url,
    repoId: repo.id
  }
  const taskSourceContext = getTaskPageRepoSourceContext(repo, 'gitlab', item.projectRef)
  // Slash-containing bases resolve to refs/remotes first, so the remote branch is what the worktree starts from.
  // shortcut: the remote is assumed to be `origin` and the MR not from a fork; upgrade with Orca's resolveRuntimeGitLabWorktreeBase if either stops holding.
  const baseBranch = `origin/${item.branchName}`
  const started = await launchWorkItemDirect({
    item: {
      provider: 'gitlab',
      type: 'mr',
      number: item.number,
      title: item.title,
      url: item.url,
      repoId: repo.id,
      branchName: item.branchName,
      baseRefName: item.baseRefName,
      pasteContent: prompt
    },
    repoId: repo.id,
    baseBranch,
    launchSource: 'task_page',
    promptDelivery: 'submit-after-ready',
    openModalFallback: () => {
      useAppStore.getState().openModal('new-workspace-composer', {
        linkedWorkItem,
        taskSourceContext,
        prefilledName: item.branchName,
        initialRepoId: repo.id,
        initialBaseBranch: baseBranch
      })
      toast.message(
        translate(
          'auto.opensalud.mrs.review.launch.1ee736bd2c',
          'Could not start the review automatically; finish it in the composer'
        )
      )
    }
  })
  if (started === true) {
    toast.success(
      translate('auto.opensalud.mrs.review.launch.71638f958d', 'Review started in a new workspace')
    )
  }
}
