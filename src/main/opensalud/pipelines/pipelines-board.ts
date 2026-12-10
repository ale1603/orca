import {
  cleanTrace,
  mrOfPipeline,
  type MrLike
} from '../../../shared/opensalud/pipelines/pipelines-rules'
import type {
  ActionResult,
  JobActionInput,
  JobRef,
  ListQuery,
  PipelineActionInput,
  PipelineJob,
  PipelineRef,
  PipelineRow
} from '../../../shared/opensalud/pipelines/pipelines-types'
import { bool, glabAction, glabGetAll, glabGetList, glabGetText, num, str } from '../glab-api'

const PAGE_SIZE = 30
const TRACE_TIMEOUT_MS = 60_000
const enc = encodeURIComponent

/** `mrs` is whatever the shared MR list has in memory: it names the MR pipelines, and is never loaded from here. */
export async function listPipelines(
  host: string,
  query: ListQuery,
  mrs: MrLike[] = []
): Promise<PipelineRow[]> {
  const params = [`per_page=${PAGE_SIZE}`, 'order_by=id', 'sort=desc']
  // GitLab has no `scope` for MR pipelines (it answers 400): they are told by their source.
  if (query.scope === 'merge_requests') {
    params.push('source=merge_request_event')
  } else if (query.scope !== 'all') {
    params.push(`scope=${query.scope}`)
  }
  if (query.ref) {
    params.push(`ref=${enc(query.ref)}`)
  }
  const rows = await glabGetList(host, `projects/${query.projectId}/pipelines?${params.join('&')}`)
  return rows.map((row) => {
    const id = num(row.id)
    const ref = str(row.ref)
    return {
      id,
      status: str(row.status),
      ref,
      sha: str(row.sha),
      source: str(row.source),
      url: str(row.web_url),
      createdAt: str(row.created_at),
      ...mrOfPipeline({ id, ref }, query.projectId, mrs)
    }
  })
}

export async function listJobs(host: string, ref: PipelineRef): Promise<PipelineJob[]> {
  // Retried attempts are not asked for: the newest attempt of each job is what the pipeline counts.
  const { rows } = await glabGetAll(
    host,
    `projects/${ref.projectId}/pipelines/${ref.pipelineId}/jobs`
  )
  return rows.map((row) => ({
    id: num(row.id),
    name: str(row.name),
    stage: str(row.stage),
    status: str(row.status),
    url: str(row.web_url) || null,
    allowFailure: bool(row.allow_failure)
  }))
}

export async function jobTrace(host: string, ref: JobRef): Promise<string> {
  return cleanTrace(
    await glabGetText(host, `projects/${ref.projectId}/jobs/${ref.jobId}/trace`, TRACE_TIMEOUT_MS)
  )
}

/** GitLab decides permissions with the user's own token; a refusal comes back as the message. */
export const actOnJob = (host: string, input: JobActionInput): Promise<ActionResult> =>
  glabAction(host, `projects/${input.projectId}/jobs/${input.jobId}/${input.kind}`)

export const actOnPipeline = (host: string, input: PipelineActionInput): Promise<ActionResult> =>
  glabAction(host, `projects/${input.projectId}/pipelines/${input.pipelineId}/${input.kind}`)
