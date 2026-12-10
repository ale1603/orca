import type { PruebasConfig } from '../../../shared/opensalud/opensalud-config'
import { epicPipelinesOf, issuesOf } from '../../../shared/opensalud/pruebas/pruebas-graphql'
import { boardLabels } from '../../../shared/opensalud/pruebas/pruebas-rules'
import type { EpicPipeline, RawIssue } from '../../../shared/opensalud/pruebas/pruebas-types'
import { cached, glabGraphql, SHARED_TTL_MS } from '../glab-api'

// The last rounds of the epics project: enough for every epic on the board; an older one is asked for by name.
const EPIC_ROUNDS = 60

// shortcut: the epics project path is assumed to be `<group>/epics` (as pruebas-children.ts does); upgrade to a config field if it ever differs.
export const epicsPath = (cfg: PruebasConfig): string => `${cfg.group}/epics`

export type PruebasEpics = {
  issues: RawIssue[]
  /** Epic iid -> its latest `Epic #N` pipeline. */
  pipelines: Record<number, EpicPipeline>
  truncated: boolean
}

// One request: the open issues with a board label (epics and local tasks) and the last rounds of the epics project.
const query = (cfg: PruebasConfig): string =>
  `query { group(fullPath: ${JSON.stringify(cfg.group)}) { issues(state: opened, includeSubgroups: true, or: { labelNames: ${JSON.stringify(boardLabels(cfg))} }, first: 100) { pageInfo { hasNextPage } nodes { iid title webUrl projectId reference(full: true) labels { nodes { title } } } } } project(fullPath: ${JSON.stringify(epicsPath(cfg))}) { pipelines(ref: ${JSON.stringify(cfg.pipelineRef)}, first: ${EPIC_ROUNDS}) { nodes { id name status jobs { nodes { id name status allowFailure } } } } } }`

/** Issues of the cycle and the latest round of each epic, shared for 30 s between the list and every card. */
export const loadPruebasEpics = (host: string, cfg: PruebasConfig): Promise<PruebasEpics> =>
  cached(
    `${host}:graphql:pruebasEpics:${cfg.group}:${boardLabels(cfg).join(',')}`,
    SHARED_TTL_MS,
    async () => {
      const data = await glabGraphql(host, query(cfg))
      const { issues, truncated } = issuesOf(data, cfg)
      return {
        issues,
        pipelines: epicPipelinesOf(data, host, epicsPath(cfg), cfg.epicsProjectId),
        truncated
      }
    }
  )
