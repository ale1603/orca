export type ItemKind = 'issue' | 'mr'
export type ItemLocator = { host: string; projectPath: string; iid: number; kind: ItemKind }

/** An issue of the epics project, as the parent of other work items. */
export type EpicRef = { iid: number; title: string; url: string }

export type TaskRow = {
  /** Unique across kinds: GitLab numbers issues and MRs separately. */
  id: string
  kind: ItemKind
  iid: number
  title: string
  project: string
  url: string
  labels: string[]
  updatedAt: string
  /** Its parent epic in GitLab's work item hierarchy; null for MRs, orphans and the epics themselves. */
  epic: EpicRef | null
}

export type MentionRow = {
  todoId: number
  action: string
  /** GitLab's own value: Issue, MergeRequest, Commit... */
  targetType: string
  title: string
  project: string
  url: string
  author: string | null
  updatedAt: string
}

/** A list read from GitLab; `truncated` says the page cap was hit, so older rows may be missing. */
export type Listed<T> = { rows: T[]; truncated: boolean }

/** A label's colours as GitLab paints it. */
export type LabelColor = { background: string; text: string }

/** `epicsUnavailable`: the hierarchy could not be read, so every row comes without its epic and `labelColors` is empty. */
export type AssignedTasks = Listed<TaskRow> & {
  epicsUnavailable: boolean
  /** Label name -> its colours, for every label the hierarchy query returned. */
  labelColors: Record<string, LabelColor>
}

export type TaskNote = { id: number; author: string; body: string; createdAt: string }

export type IssueDetail = {
  title: string
  state: string
  description: string
  author: string | null
  labels: string[]
  assignees: string[]
  url: string
  notes: TaskNote[]
}

/** The note GitLab created, so the thread grows without re-reading the issue; null when the answer was not a note. */
export type CommentResult = { ok: true; note: TaskNote | null } | { ok: false; message: string }
