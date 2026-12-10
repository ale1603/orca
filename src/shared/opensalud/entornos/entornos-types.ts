export type IssueLink = { iid: number; url: string }

export type EnvDeployment = {
  /** `success` for the deployed version; `failed` or `running` for the latest attempt; `blocked`, `created` or `skipped` for one nobody ran. */
  status: string
  ref: string | null
  sha: string | null
  /** ISO timestamp of when the deployment's job finished (or, for one that never ran, when GitLab last touched it). */
  deployedAt: string | null
  user: string | null
  pipelineUrl: string | null
}

export type DevSlot = {
  branch: string
  /** The commit and the pipeline whose deploy job put this on dev; null when GitLab recorded none. */
  sha: string | null
  pipelineId: number | null
  mr: {
    iid: number
    title: string
    url: string
    draft: boolean
    /** Status of the MR's head pipeline, lower case; null without one. */
    pipeline: string | null
    pipelineId: number | null
    /** Sha of the MR head, to tell a commit pushed after the deploy; null when GitLab did not say. */
    sha: string | null
    author: string | null
  } | null
  task: IssueLink | null
  epic: IssueLink | null
}

export type EnvInfo = {
  name: string
  tier: string
  externalUrl: string | null
  webUrl: string | null
  /** The last successful deployment: what version is running. */
  deployment: EnvDeployment | null
  /** The latest attempt that says something (success, failed or running); the last success when nothing newer does. */
  latest: EnvDeployment | null
  /** The newest deployment GitLab created but nobody ran (a ▶ in `blocked`, a `created` or `skipped` job). */
  pending: EnvDeployment | null
  devSlot: DevSlot | null
  /** Set when `deployment` is borrowed from another environment of the same project. */
  mirrorOf?: string
}

export type EnvProject = { id: number; name: string; path: string }

export type ProjectEnvs = {
  projectId: number
  envs: EnvInfo[]
  /** Why the row is incomplete: the whole read failed (no envs) or a part of it did (deployments, the MR list) with the envs kept. */
  error?: string
}

export type HealthNote =
  | { code: 'http'; httpStatus: number }
  | { code: 'expect-missing' }
  | { code: 'no-script' }
  | { code: 'bundle-ok'; path: string }
  | { code: 'bundle-failed'; path: string; httpStatus: number }
  | { code: 'timeout' }
  | { code: 'error'; message: string }

export type HealthStatus = 'up' | 'unknown' | 'down'

export type HealthResult = {
  status: HealthStatus
  httpStatus: number
  ms: number
  url: string
  note: HealthNote | null
}

export type BundleProbe = { ok: boolean; httpStatus: number; contentType: string; path: string }

export type DeployVerdict = 'none' | 'ok' | 'stale'
/** Why dev is busy or free, as `isDevBusy` of the delivery flow decides it. */
export type DevReason =
  | { code: 'no-mr' }
  | { code: 'draft' }
  | { code: 'no-pipeline' }
  | { code: 'new-pipeline' }
  | { code: 'new-commit' }
  | { code: 'validated' }
  | { code: 'pending'; pipeline: string }
export type Attempt = 'failed' | 'running'
