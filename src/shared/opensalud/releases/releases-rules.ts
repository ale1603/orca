import type {
  ManualJob,
  PendingCommit,
  Production,
  ProductionJob,
  Publishable,
  TagInfo
} from './releases-types'

// The same shape the CI job reads: the -mx tags count when it picks the next patch number.
const TAG = /^(\d{4}\.\d{2}\.)(\d+)(-mx)?$/

const monthPrefix = (now: Date): string =>
  `${now.getUTCFullYear()}.${String(now.getUTCMonth() + 1).padStart(2, '0')}.`

/** What the publish job will name the next tag: the highest patch of the month plus one. */
export function nextTag(existing: string[], now: Date): string {
  const prefix = monthPrefix(now)
  const patches = existing.flatMap((name) => {
    const match = TAG.exec(name)
    return match?.[1] === prefix ? [Number(match[2])] : []
  })
  return `${prefix}${patches.length > 0 ? Math.max(...patches) + 1 : 0}`
}

// Every run of digits counts: 2026.11.10 > 2026.11.9, v12 > v11, release-2026.11.3 works too.
const digits = (name: string): number[] => (name.match(/\d+/g) ?? []).map(Number)

function compareTags(a: TagInfo, b: TagInfo): number {
  const left = digits(a.name)
  const right = digits(b.name)
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0)
    if (diff !== 0) {
      return diff
    }
  }
  return a.createdAt.localeCompare(b.createdAt)
}

/** The highest numbered production tag: 2026.11.10 comes after 2026.11.9, whatever the dates say. */
export function latestProductionTag(tags: TagInfo[], pattern: RegExp): TagInfo | null {
  const found = tags.filter((tag) => pattern.test(tag.name))
  return found.length > 0 ? found.reduce((a, b) => (compareTags(a, b) >= 0 ? a : b)) : null
}

/**
 * Commits whose branch pipeline still offers the publish job, in the branch's order (newest merge first).
 * Jobs come newest first, so a commit run twice is offered by the newest pipeline that still has the job;
 * a re-run without the job does not hide an older pipeline that has it. Without a tag to compare, the latest ones.
 */
export function publishableOf(
  jobs: ManualJob[],
  pending: PendingCommit[] | null,
  cfg: { publishJob: string; branch: string },
  limit: number
): Publishable[] {
  const rank = new Map(pending?.map((commit, index) => [commit.sha, index]))
  const titles = new Map(pending?.map((commit) => [commit.sha, commit.title]))
  const seen = new Set<string>()
  return jobs
    .filter((job) => job.name === cfg.publishJob && job.pipeline.ref === cfg.branch)
    .filter((job) => pending === null || rank.has(job.pipeline.sha))
    .filter((job) => !seen.has(job.pipeline.sha) && seen.add(job.pipeline.sha))
    .sort((a, b) => (rank.get(a.pipeline.sha) ?? 0) - (rank.get(b.pipeline.sha) ?? 0))
    .slice(0, limit)
    .map((job) => ({
      pipelineId: job.pipeline.id,
      jobId: job.id,
      sha: job.pipeline.sha,
      title: titles.get(job.pipeline.sha) ?? ''
    }))
}

// The group's CI names Mexico's jobs with this suffix (deploy-mx, prebuild-mx, desplegar-en-dev-mx).
const isMx = (name: string): boolean => name.endsWith('-mx')
const toProductionJob = (job: { id: number; name: string }): ProductionJob => ({
  jobId: job.id,
  name: job.name
})

/** The ▶ waiting in one pipeline (the tag's), Mexico's told apart by the `-mx` suffix of the job name. */
export function productionOf(
  waiting: { id: number; name: string }[],
  pipelineId: number | null
): Production {
  return {
    pipelineId: waiting.length > 0 ? pipelineId : null,
    es: waiting.filter((job) => !isMx(job.name)).map(toProductionJob),
    mx: waiting.filter((job) => isMx(job.name)).map(toProductionJob)
  }
}

/** The manual jobs of the pipeline whose ref is the tag, grouped for the card. */
export function productionOfTag(jobs: ManualJob[], tag: string): Production {
  const waiting = jobs.filter((job) => job.pipeline.ref === tag)
  return productionOf(waiting, waiting[0]?.pipeline.id ?? null)
}
