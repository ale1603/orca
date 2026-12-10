export type PipelineScope = 'all' | 'branches' | 'tags' | 'merge_requests'
export type JobAction = 'play' | 'retry' | 'cancel'
export type PipelineAction = 'retry' | 'cancel'

/** What a gate needs to know about a job; `PipelineJob` and the shared MR cache's jobs both fit. */
export type GateJob = { name: string; status: string; allowFailure: boolean }

export type PipelineMr = { iid: number; title: string }

export type PipelineRow = {
  id: number
  status: string
  ref: string
  sha: string
  source: string
  url: string
  createdAt: string
  /** The MR a `refs/merge-requests/N/head` pipeline belongs to, when the shared MR list is in memory; null otherwise. */
  mr: PipelineMr | null
  /** That MR's head pipeline jobs when this is it: the gates without a read. Null otherwise. */
  knownJobs: GateJob[] | null
}

export type PipelineJob = {
  id: number
  name: string
  stage: string
  status: string
  url: string | null
  allowFailure: boolean
}

export type ListQuery = { projectId: number; scope: PipelineScope; ref: string }
export type JobRef = { projectId: number; jobId: number }
export type PipelineRef = { projectId: number; pipelineId: number }
export type JobActionInput = JobRef & { kind: JobAction }
export type PipelineActionInput = PipelineRef & { kind: PipelineAction }

export type ActionResult = { ok: true } | { ok: false; message: string }
