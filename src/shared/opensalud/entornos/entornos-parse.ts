// Pure readers of what GitLab answers for the environments view: a project's GraphQL environments and its REST deployments.
import { field, isJson, jsonList, num, str, type Json } from '../json-read'
import type { EnvDeployment, EnvInfo } from './entornos-types'

/** GraphQL global ids end in the numeric id: `gid://gitlab/Ci::Pipeline/30105` → 30105. */
export function gidNumber(value: unknown): number | null {
  const match = /([0-9]+)$/.exec(str(value))
  return match ? Number(match[1]) : null
}

export type EnvNode = {
  name: string
  tier: string
  externalUrl: string | null
  webUrl: string | null
  /** The last successful deployment, as `lastDeployment(status: SUCCESS)` gives it. */
  deployment: EnvDeployment | null
  /** The job of that deployment, to tell a flow deploy (`mrJobs.deploy`) from any other. */
  job: string | null
  pipelineId: number | null
}

/** The `data` of `project(fullPath){ environments { nodes { … } } }`; urls are built from the paths and the host. */
export function parseEnvNodes(data: unknown, host: string): EnvNode[] {
  const nodes = jsonList(field(field(field(data, 'project'), 'environments'), 'nodes'))
  return nodes
    .map((node) => {
      const last = field(node, 'lastDeployment')
      const job = field(last, 'job')
      const pipelinePath = str(field(field(job, 'pipeline'), 'path'))
      const path = str(node.path)
      return {
        name: str(node.name),
        tier: str(node.tier).toLowerCase() || 'other',
        externalUrl: str(node.externalUrl) || null,
        webUrl: path ? `https://${host}${path}` : null,
        deployment: isJson(last)
          ? {
              status: 'success',
              ref: str(last.ref) || null,
              sha: str(last.sha) || null,
              deployedAt: str(last.finishedAt) || null,
              user: str(field(field(last, 'triggerer'), 'name')) || null,
              pipelineUrl: pipelinePath ? `https://${host}${pipelinePath}` : null
            }
          : null,
        job: str(field(job, 'name')) || null,
        pipelineId: gidNumber(field(field(job, 'pipeline'), 'id'))
      }
    })
    .filter((node) => node.name !== '')
}

export type DeploymentRow = {
  env: string
  status: string
  job: string | null
  pipelineId: number | null
  deployment: EnvDeployment
}

/** REST `projects/:id/deployments` rows as they came (newest `updated_at` first); the deployable's `finished_at` is when the job ended. */
export function parseDeploymentRows(rows: Json[]): DeploymentRow[] {
  return rows.map((row) => {
    const deployable = field(row, 'deployable')
    const pipeline = field(deployable, 'pipeline')
    const status = str(row.status)
    return {
      env: str(field(row.environment, 'name')),
      status,
      job: str(field(deployable, 'name')) || null,
      pipelineId: num(field(pipeline, 'id')) || null,
      deployment: {
        status,
        ref: str(row.ref) || null,
        sha: str(row.sha) || null,
        deployedAt: str(field(deployable, 'finished_at')) || str(row.updated_at) || null,
        user: str(field(row.user, 'name')) || null,
        pipelineUrl: str(field(pipeline, 'web_url')) || null
      }
    }
  })
}

// Only these say something about what is (or is not) running; the rest are ▶ nobody pressed or jobs GitLab skipped.
const MEANINGFUL = new Set(['success', 'failed', 'running'])
const PENDING = new Set(['blocked', 'created', 'skipped'])

/** What put a version on a dev slot: the ref it deployed and the pipeline that did it. */
export type Holder = { ref: string; sha: string | null; pipelineId: number | null }

const holderOf = (deployment: EnvDeployment | null, pipelineId: number | null): Holder | null =>
  deployment?.ref ? { ref: deployment.ref, sha: deployment.sha, pipelineId } : null

/**
 * One environment out of its GraphQL node and the project's recent deployments. `latest` is the newest attempt that
 * says something, or the last success when none is recent; `pending` the newest deployment nobody ran; `holder` what
 * holds a dev slot, as the delivery flow's bot reads it: the newest success of a flow deploy job by `updated_at`,
 * else the last success if a flow deploy job made it. Nothing holds a slot outside the development tier.
 */
export function assembleEnv(
  node: EnvNode,
  rows: DeploymentRow[],
  deployJobs: string[]
): { env: EnvInfo; holder: Holder | null } {
  const mine = rows.filter((row) => row.env === node.name)
  const isDeploy = (job: string | null): boolean => job !== null && deployJobs.includes(job)
  const recent = mine.find((row) => row.status === 'success' && isDeploy(row.job))
  const holder =
    node.tier !== 'development'
      ? null
      : recent
        ? holderOf(recent.deployment, recent.pipelineId)
        : isDeploy(node.job)
          ? holderOf(node.deployment, node.pipelineId)
          : null
  return {
    env: {
      name: node.name,
      tier: node.tier,
      externalUrl: node.externalUrl,
      webUrl: node.webUrl,
      deployment: node.deployment,
      latest: mine.find((row) => MEANINGFUL.has(row.status))?.deployment ?? node.deployment,
      pending: mine.find((row) => PENDING.has(row.status))?.deployment ?? null,
      devSlot: null
    },
    holder
  }
}
