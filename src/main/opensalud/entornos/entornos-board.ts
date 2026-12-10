import type { EntornosConfig, PruebasConfig } from '../../../shared/opensalud/opensalud-config'
import { devSlotOf } from '../../../shared/opensalud/entornos/entornos-dev-slot'
import {
  assembleEnv,
  parseDeploymentRows,
  parseEnvNodes
} from '../../../shared/opensalud/entornos/entornos-parse'
import { mirrored } from '../../../shared/opensalud/entornos/entornos-rules'
import type { EnvProject, ProjectEnvs } from '../../../shared/opensalud/entornos/entornos-types'
import type { GroupMr } from '../../../shared/opensalud/mrs/group-mr-types'
import { loadGroupMrs } from '../mrs/group-mrs'
import {
  cached,
  field,
  glabGet,
  glabGetAll,
  glabGetList,
  glabGraphql,
  isJson,
  num,
  SHARED_TTL_MS,
  str,
  type Json
} from '../glab-api'

// Blocked, created and skipped deployments pile up on top of the real ones, so the window is the widest page GitLab gives.
const RECENT = 100
const enc = encodeURIComponent

// The probe URL is taken from here, never from the renderer: it only ever asks for an environment we listed.
const externalUrls = new Map<string, string>()
export const externalUrlOf = (projectId: number, envName: string): string | undefined =>
  externalUrls.get(`${projectId}:${envName}`)

// The project path (the key of the probe and mirror settings) is ours too: the renderer's word is never used for it.
const projectPaths = new Map<number, string>()
export async function projectPathOf(host: string, projectId: number): Promise<string> {
  const known = projectPaths.get(projectId)
  if (known !== undefined) {
    return known
  }
  const path = str(field(await glabGet(host, `projects/${projectId}`), 'path_with_namespace'))
  projectPaths.set(projectId, path)
  return path
}
export const cachedProjectPath = (projectId: number): string => projectPaths.get(projectId) ?? ''

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)
const own = <T>(map: Record<string, T>, key: string): T | undefined =>
  Object.hasOwn(map, key) ? map[key] : undefined

/** The projects of the group; one read serves Entornos, Pipelines and Releases for `SHARED_TTL_MS`. */
export async function listProjects(host: string, cfg: EntornosConfig): Promise<EnvProject[]> {
  const endpoint = `groups/${enc(cfg.group)}/projects`
  const list = await cached(`${host}:${endpoint}`, SHARED_TTL_MS, () =>
    glabGetAll(host, `${endpoint}?include_subgroups=true&archived=false`)
  )
  const projects = list.rows
    .map((row) => ({ id: num(row.id), name: str(row.name), path: str(row.path_with_namespace) }))
    .filter((project) => project.id > 0)
    .sort((a, b) => a.name.localeCompare(b.name))
  for (const project of projects) {
    projectPaths.set(project.id, project.path)
  }
  return projects
}

// One query per project: `environments` takes a single project and `deployments` a single environment in this GitLab,
// so the recent deployments of the whole project come from REST instead.
const envQuery = (path: string): string =>
  `query { project(fullPath: ${JSON.stringify(path)}) { environments(first: 100, states: ["available"]) { nodes { name tier externalUrl path lastDeployment(status: SUCCESS) { sha ref finishedAt job { name pipeline { id path } } triggerer { name } } } } } }`

const recentDeployments = (host: string, projectId: number): Promise<Json[]> =>
  glabGetList(
    host,
    `projects/${projectId}/deployments?order_by=updated_at&sort=desc&per_page=${RECENT}`
  )

/**
 * The live environments of one project: one GraphQL read (environments and their last success) and one REST read
 * (the recent deployments, for the latest attempt, what nobody ran and who holds dev). The dev slot's MR comes
 * from the shared list of open MRs, no extra reads. A failure marks that project's row, never the whole matrix;
 * a failure of one part keeps the rest and names what failed.
 */
export async function loadProjectEnvs(
  host: string,
  cfg: EntornosConfig,
  flow: PruebasConfig | null,
  input: unknown
): Promise<ProjectEnvs> {
  const request = isJson(input) ? input : {}
  const projectId = Number(request.projectId)
  if (!Number.isInteger(projectId) || projectId <= 0) {
    throw new Error('Invalid project')
  }
  try {
    const path = await projectPathOf(host, projectId)
    const errors: string[] = []
    const [nodes, rows] = await Promise.all([
      glabGraphql(host, envQuery(path)).then((data) => parseEnvNodes(data, host)),
      recentDeployments(host, projectId).then(parseDeploymentRows, (error: unknown) => {
        errors.push(`deployments: ${errorText(error)}`)
        return []
      })
    ])
    const assembled = nodes.map((node) => assembleEnv(node, rows, flow?.mrJobs.deploy ?? []))
    let mrs: GroupMr[] = []
    if (flow && assembled.some((item) => item.holder !== null)) {
      try {
        mrs = (await loadGroupMrs(host, flow.group, flow.targetBranch)).mrs
      } catch (error) {
        errors.push(`merge requests: ${errorText(error)}`)
      }
    }
    const envs = assembled.map(({ env, holder }) => {
      if (env.externalUrl) {
        externalUrls.set(`${projectId}:${env.name}`, env.externalUrl)
      }
      return holder && flow
        ? { ...env, devSlot: devSlotOf(holder, mrs, { flow, host, projectId, projectPath: path }) }
        : env
    })
    const mirrors = own(cfg.mirrors, path) ?? {}
    const result: ProjectEnvs = {
      projectId,
      envs: envs.map((env) => mirrored(env, envs, own(mirrors, env.name)))
    }
    return errors.length > 0 ? { ...result, error: errors.join('\n') } : result
  } catch (error) {
    return { projectId, envs: [], error: errorText(error) }
  }
}
