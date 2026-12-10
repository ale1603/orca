// GraphQL answers (group MRs, cycle issues, epic rounds) -> the shapes the Pruebas rules already read. No network.
import { bool, field, iidOf, jsonList, num, str, type Json } from '../json-read'
import type { GroupMr, GroupMrJob } from '../mrs/group-mr-types'
import { gidNumber, gitlabJobUrl, gitlabPipelineUrl, repoOf } from '../mrs/group-mrs-parse'
import type { PruebasConfig } from '../opensalud-config'
import type { EpicPipeline, MrDetailInput, PruebasJob, RawIssue, RawMr } from './pruebas-types'

export const rawMrOf = (mr: GroupMr): RawMr => ({
  projectId: mr.projectId,
  iid: mr.iid,
  repo: repoOf(mr.projectPath),
  title: mr.title,
  description: mr.description,
  branch: mr.sourceBranch,
  labels: mr.labels,
  draft: mr.draft,
  url: mr.url
})

// shortcut: the shared lists carry no stage and nothing in Pruebas shows it; add `stage { name }` to the selections if a view needs it.
const jobOf = (
  job: GroupMrJob,
  host: string,
  projectPath: string,
  projectId: number
): PruebasJob => ({
  id: job.id,
  name: job.name,
  stage: '',
  status: job.status,
  allowFailure: job.allowFailure,
  url: gitlabJobUrl(host, projectPath, job.id),
  projectId,
  reason: null
})

/** What a card knows about an MR from the shared list alone. */
export function mrDetailOf(mr: GroupMr, host: string): MrDetailInput {
  const head = mr.headPipeline
  return {
    projectId: mr.projectId,
    iid: mr.iid,
    draft: mr.draft,
    mergeStatus: mr.detailedMergeStatus || null,
    pipeline: head
      ? { id: head.id, status: head.status, url: gitlabPipelineUrl(host, mr.projectPath, head.id) }
      : null,
    jobs: head ? head.jobs.map((job) => jobOf(job, host, mr.projectPath, mr.projectId)) : []
  }
}

const issueOf = (node: Json, cfg: PruebasConfig): RawIssue => {
  const projectId = num(node.projectId)
  return {
    iid: iidOf(node.iid),
    projectId,
    // `reference(full: true)` is "group/project#12"; for display, the project.
    repo: repoOf(str(node.reference).replace(/#.*$/, '')),
    title: str(node.title),
    url: str(node.webUrl),
    labels: jsonList(field(node.labels, 'nodes')).map((label) => str(label.title)),
    isEpic: projectId === cfg.epicsProjectId
  }
}

/** The open issues of the group that carry a board label: epics, and local issues of the flow projects. */
export function issuesOf(
  data: unknown,
  cfg: PruebasConfig
): { issues: RawIssue[]; truncated: boolean } {
  const connection = field(field(data, 'group'), 'issues')
  const issues = jsonList(field(connection, 'nodes'))
    .map((node) => issueOf(node, cfg))
    .filter(
      (issue) => issue.iid !== 0 && (issue.isEpic || cfg.flowProjectIds.includes(issue.projectId))
    )
  return { issues, truncated: bool(field(field(connection, 'pageInfo'), 'hasNextPage')) }
}

const EPIC_ROUND = /^Epic #([0-9]+)$/

/** The latest `Epic #N` round per epic among the project's last pipelines, which GitLab lists newest first. */
export function epicPipelinesOf(
  data: unknown,
  host: string,
  epicsPath: string,
  epicsProjectId: number
): Record<number, EpicPipeline> {
  const out: Record<number, EpicPipeline> = {}
  for (const node of jsonList(field(field(field(data, 'project'), 'pipelines'), 'nodes'))) {
    const epicIid = Number(EPIC_ROUND.exec(str(node.name))?.[1])
    const id = gidNumber(node.id)
    if (!epicIid || id === 0 || out[epicIid]) {
      continue
    }
    out[epicIid] = {
      id,
      status: str(node.status).toLowerCase(),
      url: gitlabPipelineUrl(host, epicsPath, id),
      jobs: jsonList(field(node.jobs, 'nodes')).map((job) => ({
        id: gidNumber(job.id),
        name: str(job.name),
        stage: '',
        status: str(job.status).toLowerCase(),
        allowFailure: bool(job.allowFailure),
        url: gitlabJobUrl(host, epicsPath, gidNumber(job.id)),
        projectId: epicsProjectId,
        reason: null
      }))
    }
  }
  return out
}
