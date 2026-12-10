export type ReleasesConfig = {
  /** Name of the manual job that publishes the next tag (it lives in the `development` pipeline). */
  publishJob: string
  /** Regular expression a production tag name must match. */
  tagPattern: string
  /** The branch tasks are merged into. */
  branch: string
}

export type TagInfo = { name: string; sha: string; createdAt: string }
export type PendingCommit = { sha: string; title: string; createdAt: string }

/** A job waiting for a ▶ anywhere in the project, with the pipeline it belongs to (`projects/:id/jobs?scope[]=manual`). */
export type ManualJob = {
  id: number
  name: string
  createdAt: string
  pipeline: { id: number; ref: string; sha: string }
}

/** A commit of the branch whose pipeline still offers the publish job. */
export type Publishable = { pipelineId: number; jobId: number; sha: string; title: string }

export type ProductionJob = { jobId: number; name: string }

/** The ▶ still waiting in the last tag's pipeline, Spain and Mexico apart; `pipelineId` is null when nothing waits. */
export type Production = { pipelineId: number | null; es: ProductionJob[]; mx: ProductionJob[] }

export type ProjectRelease = {
  lastTag: TagInfo | null
  /** What the next tag will be called, as far as can be told now (the job decides when it runs); empty under a custom tag pattern. */
  nextTag: string
  /** Merge commits on the branch since the last tag; null when there is no tag to compare against. */
  pendingTotal: number | null
  /** True when the list hit the read cap, so the real count is higher. */
  pendingTruncated: boolean
  /** The newest few pending commits. */
  pending: PendingCommit[]
  publishable: Publishable[]
  production: Production
  /** True when the manual jobs hit the read cap, so an older pipeline's button may be missing. */
  manualJobsTruncated: boolean
}
