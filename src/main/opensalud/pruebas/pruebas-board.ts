import type { PruebasConfig } from '../../../shared/opensalud/opensalud-config'
import { mrDetailOf, rawMrOf } from '../../../shared/opensalud/pruebas/pruebas-graphql'
import { traceReason } from '../../../shared/opensalud/pruebas/pruebas-jobs'
import {
  parseAct,
  parseEpicIid,
  parseMrRef,
  parseTaskRef
} from '../../../shared/opensalud/pruebas/pruebas-parse'
import { buildTasks } from '../../../shared/opensalud/pruebas/pruebas-rules'
import { isOpenPipeline, summarize } from '../../../shared/opensalud/pruebas/pruebas-state'
import type {
  EpicPipeline,
  JobActionResult,
  MrDetailInput,
  MrRef,
  NewPipelineResult,
  MrPipelineResult,
  PruebasJob,
  PruebasList,
  TaskDetail
} from '../../../shared/opensalud/pruebas/pruebas-types'
import {
  bool,
  cached,
  field,
  glabGet,
  glabGetAll,
  glabGetText,
  glabPost,
  IMMUTABLE_TTL_MS,
  isJson,
  jsonList,
  mapLimit,
  num,
  str
} from '../glab-api'
import { loadGroupMrs } from '../mrs/group-mrs'
import { childrenOf } from './pruebas-children'
import { loadPruebasEpics } from './pruebas-epics'

const CONCURRENCY = 4
const TRACE_TAIL = 200000
const enc = encodeURIComponent
const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

const flowNames = (cfg: PruebasConfig): Set<string> =>
  new Set([
    ...Object.values(cfg.epicJobs),
    cfg.mrJobs.probar,
    ...cfg.mrJobs.deploy,
    cfg.mrJobs.validar
  ])

/** The cards: cycle issues and epic rounds (one request), the group's MRs (shared) and the epics' children (one request). */
export async function loadPruebasList(host: string, cfg: PruebasConfig): Promise<PruebasList> {
  const errors: PruebasList['errors'] = []
  const [epics, open] = await Promise.all([
    loadPruebasEpics(host, cfg),
    loadGroupMrs(host, cfg.group, cfg.targetBranch)
  ])
  const mrs = open.mrs.filter((mr) => cfg.flowProjectIds.includes(mr.projectId)).map(rawMrOf)
  const children = await childrenOf(host, cfg, epics.issues).catch((error: unknown) => {
    errors.push({ task: 'children', error: errorText(error) })
    return {}
  })
  return {
    tasks: buildTasks({ issues: epics.issues, mrs, children }, cfg),
    errors,
    truncated: epics.truncated || open.truncated
  }
}

/* ---------- what the shared lists do not have: REST, one element at a time ---------- */

async function pipelineJobs(
  host: string,
  projectId: number,
  pipelineId: number
): Promise<PruebasJob[]> {
  const list = await glabGetAll(host, `projects/${projectId}/pipelines/${pipelineId}/jobs`)
  return list.rows.map((row) => ({
    id: num(row.id),
    name: str(row.name),
    stage: str(row.stage),
    status: str(row.status),
    allowFailure: bool(row.allow_failure),
    url: str(row.web_url) || null,
    projectId,
    reason: null
  }))
}

// An epic whose latest round is older than the last 60 of the project: asked for by name (the bot cancels earlier rounds).
async function epicPipeline(
  host: string,
  cfg: PruebasConfig,
  epicIid: number
): Promise<EpicPipeline | null> {
  const [pipeline] = jsonList(
    await glabGet(
      host,
      `projects/${cfg.epicsProjectId}/pipelines?name=${enc(`Epic #${epicIid}`)}&per_page=1`
    )
  )
  if (!pipeline) {
    return null
  }
  const id = num(pipeline.id)
  return {
    id,
    status: str(pipeline.status),
    url: str(pipeline.web_url),
    jobs: await pipelineJobs(host, cfg.epicsProjectId, id)
  }
}

// An MR outside the shared window (more than 500 open MRs, or just merged): read on its own.
async function mrDetail(host: string, ref: MrRef): Promise<MrDetailInput> {
  const mr = await glabGet(host, `projects/${ref.projectId}/merge_requests/${ref.iid}`)
  const head = field(mr, 'head_pipeline')
  const headId = num(field(head, 'id'))
  return {
    ...ref,
    draft: bool(field(mr, 'draft')),
    mergeStatus: str(field(mr, 'detailed_merge_status')) || null,
    pipeline: head
      ? { id: headId, status: str(field(head, 'status')), url: str(field(head, 'web_url')) }
      : null,
    jobs: head ? await pipelineJobs(host, ref.projectId, headId) : []
  }
}

// The trace is plain text; only failed flow jobs need it, to say why they refused or failed. A finished job's trace never changes.
async function withReasons(host: string, cfg: PruebasConfig, jobs: PruebasJob[]): Promise<void> {
  const names = flowNames(cfg)
  await mapLimit(
    jobs.filter((job) => job.status === 'failed' && names.has(job.name)),
    CONCURRENCY,
    async (job) => {
      const endpoint = `projects/${job.projectId}/jobs/${job.id}/trace`
      try {
        const trace = await cached(`${host}:${endpoint}`, IMMUTABLE_TTL_MS, () =>
          glabGetText(host, endpoint)
        )
        job.reason = traceReason(trace.slice(-TRACE_TAIL))
      } catch {
        job.reason = null
      }
    }
  )
}

/** Pipelines and state of one card, from the shared lists when they have it; a failure in one MR only marks that MR. */
export async function loadPruebasTask(
  host: string,
  cfg: PruebasConfig,
  input: unknown
): Promise<TaskDetail> {
  const { epicIid, mrs } = parseTaskRef(isJson(input) ? input : undefined, cfg)
  const [epics, open] = await Promise.all([
    loadPruebasEpics(host, cfg),
    loadGroupMrs(host, cfg.group, cfg.targetBranch)
  ])
  const [epic, details] = await Promise.all([
    // A cached round is a plain value: wrapped so the aggregator only ever sees promises.
    Promise.resolve(
      epicIid === null ? null : (epics.pipelines[epicIid] ?? epicPipeline(host, cfg, epicIid))
    ),
    mapLimit(mrs, CONCURRENCY, (ref) => {
      const known = open.mrs.find((mr) => mr.projectId === ref.projectId && mr.iid === ref.iid)
      return known
        ? Promise.resolve(mrDetailOf(known, host))
        : mrDetail(host, ref).catch((error: unknown): MrDetailInput => ({
            ...ref,
            draft: false,
            mergeStatus: null,
            pipeline: null,
            jobs: [],
            error: errorText(error)
          }))
    })
  ])
  await withReasons(host, cfg, [...(epic?.jobs ?? []), ...details.flatMap((mr) => mr.jobs)])
  return summarize({ epicIid, epic, mrs: details }, cfg)
}

/** Play (with an optional MOTIVO) or retry of one job; GitLab decides permissions with the user's token. */
export async function actOnJob(
  host: string,
  cfg: PruebasConfig,
  input: unknown
): Promise<JobActionResult> {
  const { project, jobId, kind, motivo } = parseAct(isJson(input) ? input : undefined, cfg)
  const body =
    kind === 'play' && motivo
      ? { job_variables_attributes: [{ key: 'MOTIVO', value: motivo }] }
      : undefined
  const job = await glabPost(host, `projects/${project}/jobs/${jobId}/${kind}`, body)
  return {
    jobId: num(field(job, 'id')),
    status: str(field(job, 'status')),
    url: str(field(job, 'web_url')) || null
  }
}

/**
 * Creates the `Epic #N` pipeline in the epics project, as the bot does. Its source is `api`, so the probar job
 * stays manual for a person to press. If a round is already open, no second one is created.
 */
export async function newEpicPipeline(
  host: string,
  cfg: PruebasConfig,
  input: unknown
): Promise<NewPipelineResult> {
  const epicIid = parseEpicIid(input)
  const issue = await glabGet(host, `projects/${cfg.epicsProjectId}/issues/${epicIid}`)
  if (str(field(issue, 'state')) !== 'opened') {
    throw new Error(`Epic #${epicIid} is not open`)
  }
  const [last] = jsonList(
    await glabGet(
      host,
      `projects/${cfg.epicsProjectId}/pipelines?name=${enc(`Epic #${epicIid}`)}&per_page=1`
    )
  )
  if (last && isOpenPipeline(str(last.status))) {
    return { created: false, id: num(last.id), url: str(last.web_url), status: str(last.status) }
  }
  const created = await glabPost(host, `projects/${cfg.epicsProjectId}/pipeline`, {
    ref: cfg.pipelineRef,
    variables: [{ key: 'EPIC_IID', value: String(epicIid) }]
  })
  return {
    created: true,
    id: num(field(created, 'id')),
    url: str(field(created, 'web_url')),
    status: str(field(created, 'status'))
  }
}

/** The MR's own "Run pipeline" (tasks without epic and hotfixes): creates a merge request pipeline. */
export async function runMrPipeline(
  host: string,
  cfg: PruebasConfig,
  input: unknown
): Promise<MrPipelineResult> {
  const { projectId, iid } = parseMrRef(input, cfg)
  const pipeline = await glabPost(host, `projects/${projectId}/merge_requests/${iid}/pipelines`)
  return {
    id: num(field(pipeline, 'id')),
    url: str(field(pipeline, 'web_url')),
    status: str(field(pipeline, 'status'))
  }
}
