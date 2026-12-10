// Who holds dev, with no extra reads: the open MR of the deployed ref from the shared group list, and what its description cites.
import type { GroupMr } from '../mrs/group-mr-types'
import type { PruebasConfig } from '../opensalud-config'
import { epicRefs, mrIssueNumber } from '../pruebas/pruebas-rules'
import type { Holder } from './entornos-parse'
import type { DevSlot } from './entornos-types'

const MR_REF = /^refs[/]merge-requests[/]([0-9]+)[/]head$/

export type DevSlotContext = {
  flow: PruebasConfig
  host: string
  projectId: number
  projectPath: string
}

/**
 * The MR that deployed `holder.ref` (an MR ref, as MR pipelines record it, or a branch) among the project's open MRs,
 * with the task (`Closes #N`) and the epic (`epics#N`) of its description, as the delivery flow's bot resolves them.
 * A ref nobody has an open MR for (the base branch, a merged or closed one) is a free slot.
 */
export function devSlotOf(holder: Holder, mrs: GroupMr[], ctx: DevSlotContext): DevSlot {
  const own = mrs.filter((mr) => mr.projectId === ctx.projectId)
  const byRef = MR_REF.exec(holder.ref)
  const mr = byRef
    ? own.find((candidate) => candidate.iid === Number(byRef[1]))
    : own.find((candidate) => candidate.sourceBranch === holder.ref)
  if (!mr) {
    return {
      branch: holder.ref,
      sha: holder.sha,
      pipelineId: holder.pipelineId,
      mr: null,
      task: null,
      epic: null
    }
  }
  const task = mrIssueNumber({ description: mr.description, branch: mr.sourceBranch })
  const [epic] = epicRefs(mr.description, ctx.flow)
  return {
    branch: mr.sourceBranch,
    sha: holder.sha,
    pipelineId: holder.pipelineId,
    mr: {
      iid: mr.iid,
      title: mr.title,
      url: mr.url,
      draft: mr.draft,
      pipeline: mr.headPipeline ? mr.headPipeline.status.toLowerCase() : null,
      pipelineId: mr.headPipeline?.id ?? null,
      sha: mr.diffHeadSha || null,
      author: mr.author || null
    },
    task:
      task === null
        ? null
        : { iid: task, url: `https://${ctx.host}/${ctx.projectPath}/-/issues/${task}` },
    epic:
      epic === undefined
        ? null
        : { iid: epic, url: `https://${ctx.host}/${ctx.flow.group}/epics/-/issues/${epic}` }
  }
}
