import { field, iidOf, jsonList, str } from '../json-read'
import type { ChildRef } from './pruebas-types'

/** The work-item nodes of the epics (GraphQL, iids as text) -> epic iid to its child tasks; a child without iid or project is dropped. */
export function toEpicChildren(nodes: unknown): Record<number, ChildRef[]> {
  const out: Record<number, ChildRef[]> = {}
  for (const node of jsonList(nodes)) {
    const epicIid = iidOf(node.iid)
    if (!epicIid) {
      continue
    }
    const hierarchy = jsonList(node.widgets).find((widget) => widget.type === 'HIERARCHY')
    out[epicIid] = jsonList(field(field(hierarchy, 'children'), 'nodes'))
      .map((child) => ({
        projectPath: str(field(child.namespace, 'fullPath')),
        iid: iidOf(child.iid)
      }))
      .filter((child) => child.projectPath !== '' && child.iid !== 0)
  }
  return out
}
