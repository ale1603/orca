import type { GroupMr } from '../../../shared/opensalud/mrs/group-mr-types'
import { parseGroupMr, parseGroupMrs } from '../../../shared/opensalud/mrs/group-mrs-parse'
import { cached, field, glabGraphql, peek, SHARED_TTL_MS } from '../glab-api'

const PAGE_SIZE = 100
const MAX_PAGES = 5

// Every field a section needs, read once for the whole group (subgroups included): Pruebas, MRs, Entornos and Pipelines share it.
const MR_FIELDS =
  'iid draft title description sourceBranch targetBranch diffHeadSha webUrl createdAt updatedAt detailedMergeStatus conflicts ' +
  'labels { nodes { title } } project { id fullPath } author { username } reviewers { nodes { id username } } ' +
  'approvedBy { nodes { username } } assignees { nodes { username } } ' +
  'headPipeline { id status jobs(first: 60) { nodes { id name status allowFailure manualJob } } }'

const pageQuery = (group: string, targetBranch: string, cursor: string | null): string =>
  `query { group(fullPath: ${JSON.stringify(group)}) { mergeRequests(state: opened, targetBranches: [${JSON.stringify(targetBranch)}], includeSubgroups: true, first: ${PAGE_SIZE}${cursor === null ? '' : `, after: ${JSON.stringify(cursor)}`}) { pageInfo { hasNextPage endCursor } nodes { ${MR_FIELDS} } } } }`

const listKey = (host: string, group: string, targetBranch: string): string =>
  `${host}:graphql:groupMrs:${group}:${targetBranch}`

export type GroupMrs = { mrs: GroupMr[]; truncated: boolean }

/** The open MRs of the group towards `targetBranch`, page by page up to the cap; one read serves every section for 30 s. */
export const loadGroupMrs = (
  host: string,
  group: string,
  targetBranch: string
): Promise<GroupMrs> =>
  cached(listKey(host, group, targetBranch), SHARED_TTL_MS, async () => {
    const mrs: GroupMr[] = []
    let cursor: string | null = null
    let more = true
    for (let page = 0; more && page < MAX_PAGES; page += 1) {
      const result = parseGroupMrs(await glabGraphql(host, pageQuery(group, targetBranch, cursor)))
      mrs.push(...result.mrs)
      more = result.hasNextPage && result.endCursor !== null
      cursor = result.endCursor
    }
    return { mrs, truncated: more }
  })

/** What the cache holds, without loading: for sections that only decorate what another one already read. */
export const peekGroupMrs = (
  host: string,
  group: string,
  targetBranch: string
): GroupMr[] | undefined => peek<GroupMrs>(listKey(host, group, targetBranch))?.mrs

/** One MR with the same fields as the list, for re-reading only the element a write touched; null when GitLab has no such MR. */
export async function loadGroupMr(
  host: string,
  projectPath: string,
  iid: number
): Promise<GroupMr | null> {
  const data = await glabGraphql(
    host,
    `query { project(fullPath: ${JSON.stringify(projectPath)}) { mergeRequest(iid: ${JSON.stringify(String(iid))}) { ${MR_FIELDS} } } }`
  )
  return parseGroupMr(field(field(data, 'project'), 'mergeRequest'))
}
