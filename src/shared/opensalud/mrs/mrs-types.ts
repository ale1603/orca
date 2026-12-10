export type MrLocator = { host: string; projectPath: string; iid: number }

/** What the edit buttons need to know about an open MR. */
export type MrEditState = { draft: boolean; assignedToMe: boolean }

export type ReviewerMode = 'assign' | 'take' | 'release'

export type ApproveResult = { ok: true } | { ok: false; message: string }

export type ReviewConfig = {
  /** Prompt template when the project has none; `{url}` and `{iid}` are replaced. */
  default: string
  /** Project path (`group/project`) -> prompt template. */
  byProject: Record<string, string>
}
