/** One job of an MR's head pipeline as the group list brings it; `status` in lowercase, like REST. */
export type GroupMrJob = {
  id: number
  name: string
  status: string
  allowFailure: boolean
  manual: boolean
}

export type GroupMrPipeline = { id: number; status: string; jobs: GroupMrJob[] }

/** An open MR of the group, read once by GraphQL and shared by Pruebas, MRs, Entornos and Pipelines. */
export type GroupMr = {
  projectId: number
  /** `group/subgroup/project`, as GitLab writes it in urls. */
  projectPath: string
  iid: number
  title: string
  description: string
  draft: boolean
  sourceBranch: string
  targetBranch: string
  /** Sha of the MR's head commit; empty when GitLab did not say. Entornos compares it with what dev deployed. */
  diffHeadSha: string
  url: string
  createdAt: string
  updatedAt: string
  /** Username of the author. */
  author: string
  reviewers: { id: number; username: string }[]
  /** Usernames. */
  approvedBy: string[]
  /** Usernames; what the MR dialog needs to say whether I am assigned. */
  assignees: string[]
  labels: string[]
  /** GitLab's `detailedMergeStatus` in lowercase (`mergeable`, `conflict`, `draft_status`, `unchecked`, ...). */
  detailedMergeStatus: string
  conflicts: boolean
  headPipeline: GroupMrPipeline | null
}
