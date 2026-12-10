/** Where the MR stands in the delivery flow, from the jobs of its head pipeline. */
export type MrGate = 'sin-probar' | 'en-dev' | 'dev-fallo' | 'validada' | 'sin-pipeline'

export type ReviewMr = {
  projectId: number
  iid: number
  repo: string
  title: string
  description: string
  branch: string
  targetBranch: string
  labels: string[]
  draft: boolean
  url: string
  /** Username of the author. */
  author: string
  /** Username of the single reviewer (GitLab Community keeps one), or null. */
  reviewer: string | null
  reviewerId: number | null
  /** Usernames, from the shared group list. */
  approvedBy: string[]
  /** When the MR was opened: the age the review queue is ordered by. */
  createdAt: string
  updatedAt: string
  gate: MrGate
}

export type ReviewTask = {
  /** `epic:<iid>`, `group:<first MR key>` or `mr:<projectId>!<iid>`. */
  key: string
  kind: 'epic' | 'group' | 'mr'
  /** `#<iid>` for an epic, `<repo>!<iid>` otherwise. */
  ref: string
  title: string
  url: string
  epicIid: number | null
  mrs: ReviewMr[]
}

/** A task as one view shows it: the MRs that belong to the view and how many of the task's MRs are left out. */
export type ReviewView = { task: ReviewTask; mrs: ReviewMr[]; hidden: number }

export type ReviewState =
  | 'approved-by-me'
  | 'approved'
  | 'reviewing-me'
  | 'reviewing'
  | 'unassigned'

export type ReviewBoard = {
  me: { id: number; username: string }
  tasks: ReviewTask[]
  /** The MR query used up its page cap, so older MRs may be missing. */
  truncated: boolean
  errors: { task: string; error: string }[]
}
