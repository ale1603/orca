import type { EnvProject } from '../../../../shared/opensalud/entornos/entornos-types'
import type {
  PipelineJob,
  PipelineRow,
  PipelineScope
} from '../../../../shared/opensalud/pipelines/pipelines-types'
import { scopedProjectIds } from '../../../../shared/opensalud/projects-scope'
import { useOpenSaludConfig } from '../use-config'
import { useGroupProjects } from '../use-projects'
import { useRemote, type Remote } from '../use-remote'

const NO_PIPELINES: PipelineRow[] = []
const NO_JOBS: PipelineJob[] = []

/** The projects of Entornos' selection, with their names: the shared group list narrowed by the config, so a new pick needs no read. */
export function useScopedProjects(): Remote<EnvProject[]> {
  const settings = useOpenSaludConfig().data
  const all = useGroupProjects()
  const ids = settings ? scopedProjectIds(settings) : []
  return { ...all, data: all.data.filter((project) => ids.includes(project.id)) }
}

export function usePipelineList(
  projectId: number | null,
  scope: PipelineScope,
  ref: string
): Remote<PipelineRow[]> {
  const key = projectId === null ? null : `pipelines:list|${projectId}|${scope}|${ref}`
  return useRemote(
    key,
    NO_PIPELINES,
    () =>
      projectId === null
        ? Promise.resolve(NO_PIPELINES)
        : window.api.opensalud.pipelines.list({ projectId, scope, ref }),
    true
  )
}

/** `version` changes when something that alters the jobs happened elsewhere (a pipeline action, a refresh); null project = read nothing yet. */
export function usePipelineJobs(
  projectId: number | null,
  pipelineId: number,
  version = 0
): Remote<PipelineJob[]> {
  return useRemote(
    projectId === null ? null : `pipelines:jobs|${projectId}|${pipelineId}|${version}`,
    NO_JOBS,
    () =>
      projectId === null
        ? Promise.resolve(NO_JOBS)
        : window.api.opensalud.pipelines.jobs({ projectId, pipelineId })
  )
}
