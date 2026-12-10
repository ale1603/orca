import type { PruebasConfig } from '../../../shared/opensalud/opensalud-config'
import { toEpicChildren } from '../../../shared/opensalud/pruebas/pruebas-children'
import type { ChildRef, RawIssue } from '../../../shared/opensalud/pruebas/pruebas-types'
import { field, glabGraphql } from '../glab-api'

// Child tasks of the cycle epics, from the work-items hierarchy (the same GraphQL family the Tareas section reads).
// shortcut: the epics project path is assumed to be `<group>/epics`; upgrade to a config field if it ever differs.
const childrenQuery = (project: string, iids: number[]): string =>
  `query { project(fullPath: ${JSON.stringify(project)}) { workItems(iids: ${JSON.stringify(iids.map(String))}) { nodes { iid widgets(onlyTypes: [HIERARCHY]) { type ... on WorkItemWidgetHierarchy { children { nodes { iid namespace { fullPath } } } } } } } } }`

/** The children of the epics among `issues`, by epic iid. */
export async function childrenOf(
  host: string,
  cfg: PruebasConfig,
  issues: RawIssue[]
): Promise<Record<number, ChildRef[]>> {
  const epicIids = issues.filter((issue) => issue.isEpic).map((issue) => issue.iid)
  if (epicIids.length === 0) {
    return {}
  }
  const data = await glabGraphql(host, childrenQuery(`${cfg.group}/epics`, epicIids))
  return toEpicChildren(field(field(field(data, 'project'), 'workItems'), 'nodes'))
}
