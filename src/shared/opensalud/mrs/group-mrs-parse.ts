// The group's open MRs as GraphQL answers them -> GroupMr. Ids come as `gid://gitlab/Project/12`, statuses as `MANUAL`.
import { bool, field, iidOf, jsonList, str, type Json } from '../json-read'
import type { GroupMr, GroupMrJob, GroupMrPipeline } from './group-mr-types'

/** The number at the end of a GraphQL global id (`gid://gitlab/Ci::Build/67685` -> 67685); 0 when missing or not a number. */
export const gidNumber = (value: unknown): number => Number(str(value).split('/').pop()) || 0

/** `group/subgroup/project` -> `project`, for display. */
export const repoOf = (projectPath: string): string => projectPath.split('/').pop() ?? ''

/** GitLab's web urls are fixed by project path and id, so the list needs no url fields for jobs and pipelines. */
export const gitlabJobUrl = (host: string, projectPath: string, jobId: number): string =>
  `https://${host}/${projectPath}/-/jobs/${jobId}`
export const gitlabPipelineUrl = (host: string, projectPath: string, pipelineId: number): string =>
  `https://${host}/${projectPath}/-/pipelines/${pipelineId}`

const lower = (value: unknown): string => str(value).toLowerCase()
const nodes = (connection: unknown): Json[] => jsonList(field(connection, 'nodes'))
const usernames = (connection: unknown): string[] =>
  nodes(connection)
    .map((node) => str(node.username))
    .filter((name) => name !== '')

const jobOf = (node: Json): GroupMrJob => ({
  id: gidNumber(node.id),
  name: str(node.name),
  status: lower(node.status),
  allowFailure: bool(node.allowFailure),
  manual: bool(node.manualJob)
})

function pipelineOf(value: unknown): GroupMrPipeline | null {
  const id = gidNumber(field(value, 'id'))
  if (id === 0) {
    return null
  }
  return {
    id,
    status: lower(field(value, 'status')),
    jobs: nodes(field(value, 'jobs'))
      .map(jobOf)
      .filter((job) => job.id !== 0)
  }
}

/** One `MergeRequest` node; null when it lacks an iid or a project (nothing could be done with it). */
export function parseGroupMr(node: unknown): GroupMr | null {
  const iid = iidOf(field(node, 'iid'))
  const project = field(node, 'project')
  const projectId = gidNumber(field(project, 'id'))
  const projectPath = str(field(project, 'fullPath'))
  if (iid === 0 || projectId === 0 || projectPath === '') {
    return null
  }
  return {
    projectId,
    projectPath,
    iid,
    title: str(field(node, 'title')),
    description: str(field(node, 'description')),
    draft: bool(field(node, 'draft')),
    sourceBranch: str(field(node, 'sourceBranch')),
    targetBranch: str(field(node, 'targetBranch')),
    diffHeadSha: str(field(node, 'diffHeadSha')),
    url: str(field(node, 'webUrl')),
    createdAt: str(field(node, 'createdAt')),
    updatedAt: str(field(node, 'updatedAt')),
    author: str(field(field(node, 'author'), 'username')),
    reviewers: nodes(field(node, 'reviewers'))
      .map((user) => ({ id: gidNumber(user.id), username: str(user.username) }))
      .filter((user) => user.id !== 0),
    approvedBy: usernames(field(node, 'approvedBy')),
    assignees: usernames(field(node, 'assignees')),
    labels: nodes(field(node, 'labels'))
      .map((label) => str(label.title))
      .filter((title) => title !== ''),
    detailedMergeStatus: lower(field(node, 'detailedMergeStatus')),
    conflicts: bool(field(node, 'conflicts')),
    headPipeline: pipelineOf(field(node, 'headPipeline'))
  }
}

/** The `data` of one `group.mergeRequests` page: its MRs and where the next page starts. */
export function parseGroupMrs(data: unknown): {
  mrs: GroupMr[]
  hasNextPage: boolean
  endCursor: string | null
} {
  const connection = field(field(data, 'group'), 'mergeRequests')
  const pageInfo = field(connection, 'pageInfo')
  const endCursor = str(field(pageInfo, 'endCursor'))
  return {
    mrs: nodes(connection)
      .map(parseGroupMr)
      .filter((mr): mr is GroupMr => mr !== null),
    hasNextPage: bool(field(pageInfo, 'hasNextPage')),
    endCursor: endCursor === '' ? null : endCursor
  }
}
