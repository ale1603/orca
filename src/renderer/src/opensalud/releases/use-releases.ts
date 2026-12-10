import type { ProjectRelease } from '../../../../shared/opensalud/releases/releases-types'
import { useRemote, type Remote } from '../use-remote'

export function useProjectRelease(projectId: number): Remote<ProjectRelease | null> {
  return useRemote(
    `releases:${projectId}`,
    null,
    () => window.api.opensalud.releases.project({ projectId }),
    true
  )
}
