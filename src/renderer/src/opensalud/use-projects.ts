import type { EnvProject } from '../../../shared/opensalud/entornos/entornos-types'
import { useRemote, type Remote } from './use-remote'

const NO_PROJECTS: EnvProject[] = []

/** Nothing to list until the host and the environments block exist: main would only answer with an error. */
async function loadGroupProjects(): Promise<EnvProject[]> {
  const config = await window.api.opensalud.config.get()
  if (!config.gitlabHost || !config.entornos) {
    return NO_PROJECTS
  }
  return window.api.opensalud.entornos.projects()
}

/** Every project of the group under one key for Entornos, Pipelines and Releases; main keeps the GitLab list 30 s. */
export function useGroupProjects(): Remote<EnvProject[]> {
  return useRemote('opensalud:projects', NO_PROJECTS, loadGroupProjects, true)
}
