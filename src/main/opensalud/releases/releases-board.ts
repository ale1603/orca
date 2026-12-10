import {
  latestProductionTag,
  nextTag,
  productionOfTag,
  publishableOf
} from '../../../shared/opensalud/releases/releases-rules'
import { DEFAULT_TAG_PATTERN } from '../../../shared/opensalud/releases/releases-config'
import type {
  ManualJob,
  PendingCommit,
  ProjectRelease,
  ReleasesConfig,
  TagInfo
} from '../../../shared/opensalud/releases/releases-types'
import { field, glabGetList, num, str, type Json } from '../glab-api'

const PAGE = 100
const PENDING_SHOWN = 5
const PUBLISHABLE_MAX = 10
/** Pages of manual jobs read at most per project; each page is one call. */
const MANUAL_JOB_PAGES = 3
const enc = encodeURIComponent

async function readTags(host: string, projectId: number): Promise<TagInfo[]> {
  const rows = await glabGetList(
    host,
    `projects/${projectId}/repository/tags?per_page=${PAGE}&order_by=updated&sort=desc`
  )
  return rows.map((row) => ({
    name: str(row.name),
    sha: str(field(row.commit, 'id')),
    createdAt: str(field(row.commit, 'created_at'))
  }))
}

/**
 * Merge commits of the branch the tag does not contain, newest first; `first_parent` leaves out the commits each
 * merge brought in, so what is listed is what the publish job offers. One page: a hundred merges without a tag
 * does not happen, and if it did the count says `+`.
 */
async function readPending(
  host: string,
  projectId: number,
  from: string,
  branch: string
): Promise<{ commits: PendingCommit[]; truncated: boolean }> {
  const rows = await glabGetList(
    host,
    `projects/${projectId}/repository/commits?ref_name=${enc(from)}..${enc(branch)}&first_parent=true&per_page=${PAGE}`
  )
  const commits = rows.map((row) => ({
    sha: str(row.id),
    title: str(row.title),
    createdAt: str(row.created_at)
  }))
  return { commits, truncated: rows.length >= PAGE }
}

const readManualJob = (row: Json): ManualJob => ({
  id: num(row.id),
  name: str(row.name),
  createdAt: str(row.created_at),
  pipeline: {
    id: num(field(row.pipeline, 'id')),
    ref: str(field(row.pipeline, 'ref')),
    sha: str(field(row.pipeline, 'sha'))
  }
})

/**
 * Jobs waiting for a ▶ anywhere in the project, newest first. Everything Releases needs was created after the last
 * tag's commit (the pipelines of the pending merges and the tag's own pipeline), so reading stops once a page reaches
 * older jobs. shortcut: 3 pages at most; a project with 300 newer manual jobs says so with `truncated`.
 */
async function readManualJobs(
  host: string,
  projectId: number,
  since: string | null
): Promise<{ jobs: ManualJob[]; truncated: boolean }> {
  const jobs: ManualJob[] = []
  const floor = since === null ? Number.NaN : Date.parse(since)
  for (let page = 1; page <= MANUAL_JOB_PAGES; page++) {
    const rows = await glabGetList(
      host,
      `projects/${projectId}/jobs?scope[]=manual&per_page=${PAGE}&page=${page}`
    )
    jobs.push(...rows.map(readManualJob))
    const oldest = Date.parse(jobs.at(-1)?.createdAt ?? '')
    if (rows.length < PAGE || Number.isNaN(floor) || oldest < floor) {
      return { jobs, truncated: false }
    }
  }
  return { jobs, truncated: true }
}

/** Read-only: everything needed to decide what to publish. Publishing itself goes through the pipelines handlers. */
export async function loadProjectRelease(
  host: string,
  cfg: ReleasesConfig,
  projectId: number
): Promise<ProjectRelease> {
  const tags = await readTags(host, projectId)
  const lastTag = latestProductionTag(tags, new RegExp(cfg.tagPattern))
  const [pending, manual] = await Promise.all([
    lastTag ? readPending(host, projectId, lastTag.name, cfg.branch) : Promise.resolve(null),
    readManualJobs(host, projectId, lastTag?.createdAt ?? null)
  ])
  return {
    lastTag,
    // The job numbers tags as YYYY.MM.N; under any other pattern a preview would be a guess.
    nextTag:
      cfg.tagPattern === DEFAULT_TAG_PATTERN
        ? nextTag(
            tags.map((tag) => tag.name),
            new Date()
          )
        : '',
    pendingTotal: pending?.commits.length ?? null,
    pendingTruncated: pending?.truncated ?? false,
    pending: pending?.commits.slice(0, PENDING_SHOWN) ?? [],
    publishable: publishableOf(manual.jobs, pending?.commits ?? null, cfg, PUBLISHABLE_MAX),
    production: lastTag
      ? productionOfTag(manual.jobs, lastTag.name)
      : { pipelineId: null, es: [], mx: [] },
    manualJobsTruncated: manual.truncated
  }
}
