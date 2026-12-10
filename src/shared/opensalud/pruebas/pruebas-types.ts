export type JobAction = 'play' | 'retry'
export type JobConfirm = 'merge' | 'return' | 'no-dev'

export type PruebasJob = {
  id: number
  name: string
  stage: string
  status: string
  /** GitLab tolerates this job's failure (`allow_failure`, or an exit code it lists): a notice, not a red state. */
  allowFailure: boolean
  url: string | null
  projectId: number
  /** Why a failed flow job refused or failed (stderr lines of its trace); null when unknown. */
  reason: string[] | null
}

export type DecoratedJob = PruebasJob & {
  /** Part of the delivery flow, as opposed to tests or analysis jobs. */
  flow: boolean
  action: JobAction | null
  confirm: JobConfirm | null
}

export type MrRef = { projectId: number; iid: number }

/** A child task of an epic: its project path (`group/project`) and issue number there. */
export type ChildRef = { projectPath: string; iid: number }

export type RawIssue = {
  iid: number
  projectId: number
  repo: string
  title: string
  url: string
  labels: string[]
  isEpic: boolean
}

export type RawMr = MrRef & {
  repo: string
  title: string
  description: string
  branch: string
  labels: string[]
  draft: boolean
  url: string
}

export type PruebasMr = Omit<RawMr, 'description'>

export type MrState =
  | 'draft'
  | 'no-pipeline'
  | 'unknown'
  | 'probar-ready'
  | 'probar-failed'
  | 'deploying'
  | 'deploy-failed'
  | 'in-dev'
  | 'validate-failed'
  | 'merge-ready'

export type EpicState =
  | 'no-pipeline'
  | 'canceled'
  | 'merged'
  | 'validar-failed'
  | 'mergeando'
  | 'mergear-failed'
  | 'mergear-ready'
  | 'validando'
  | 'probar-failed'
  | 'probar-ready'
  | 'deploy-failed'
  | 'probando'
  | 'waiting-draft'
  | 'validar-ready'
  | 'unknown'

/** `returned`, `mergeable` and `in-pruebas` are decided by the task's label, not by a pipeline. */
export type TaskState = EpicState | MrState | 'no-mrs' | 'returned' | 'mergeable' | 'in-pruebas'

export type PipelineInfo = { id: number; status: string; url: string }

export type EpicPipeline = PipelineInfo & { jobs: PruebasJob[] }

export type MrDetailInput = MrRef & {
  draft: boolean
  mergeStatus: string | null
  pipeline: PipelineInfo | null
  jobs: PruebasJob[]
  /** Set when this MR's detail could not be loaded. */
  error?: string
}

export type MrDetail = Omit<MrDetailInput, 'jobs'> & { jobs: DecoratedJob[]; state: MrState }

export type TaskDetail = {
  epic: { pipeline: PipelineInfo | null; jobs: DecoratedJob[]; state: EpicState } | null
  mrs: MrDetail[]
  state: TaskState
  /** Some job advances by itself, so the card should be reloaded soon. */
  live: boolean
}

export type TaskKind = 'epic' | 'issue' | 'mr'

export type PruebasTask = {
  key: string
  kind: TaskKind
  ref: string
  title: string
  url: string
  label: string | null
  labels: string[]
  hotfix: boolean
  epicIid: number | null
  mrs: PruebasMr[]
  detail: TaskDetail | null
  /** Set when the card's detail failed to load. */
  error?: string
}

export type PruebasList = {
  tasks: PruebasTask[]
  errors: { task: string; error: string }[]
  /** A query used up its page cap, so older entries may be missing. */
  truncated: boolean
}

export type JobActionResult = { jobId: number; status: string; url: string | null }

export type NewPipelineResult = { created: boolean; id: number; url: string; status: string }

export type MrPipelineResult = { id: number; url: string; status: string }
