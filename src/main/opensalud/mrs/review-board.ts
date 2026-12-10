import type { PruebasConfig } from '../../../shared/opensalud/opensalud-config'
import { groupMrs, toReviewMr, type EpicTitle } from '../../../shared/opensalud/mrs/review-rules'
import type { ReviewBoard, ReviewMr } from '../../../shared/opensalud/mrs/review-types'
import { epicRefs } from '../../../shared/opensalud/pruebas/pruebas-rules'
import { cached, glabGetAll, glabUser, num, SHARED_TTL_MS, str } from '../glab-api'
import { loadGroupMr, loadGroupMrs } from './group-mrs'

const MAX_EPICS = 100
const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

/** Titles of the epics the MRs cite; closed epics included (`state=all`), so an old MR still shows a title. */
function epicTitles(host: string, cfg: PruebasConfig, iids: number[]): Promise<EpicTitle[]> {
  if (iids.length === 0) {
    return Promise.resolve([])
  }
  const endpoint = `projects/${cfg.epicsProjectId}/issues?${iids.map((iid) => `iids%5B%5D=${iid}`).join('&')}&state=all`
  return cached(`${host}:${endpoint}`, SHARED_TTL_MS, async () =>
    (await glabGetAll(host, endpoint)).rows.map((row) => ({
      iid: num(row.iid),
      title: str(row.title),
      url: str(row.web_url)
    }))
  )
}

/** The open MRs of the flow projects from the shared group list, grouped by epic; one extra read for the epic titles. */
export async function loadReviewBoard(host: string, cfg: PruebasConfig): Promise<ReviewBoard> {
  const errors: ReviewBoard['errors'] = []
  const [me, list] = await Promise.all([
    glabUser(host),
    loadGroupMrs(host, cfg.group, cfg.targetBranch)
  ])
  const mrs = list.mrs
    .filter((mr) => cfg.flowProjectIds.includes(mr.projectId))
    .map((mr) => toReviewMr(mr, cfg))
  const iids = [
    ...new Set(mrs.flatMap((item) => epicRefs(`${item.title}\n${item.description}`, cfg)))
  ].slice(0, MAX_EPICS)
  const epics = await epicTitles(host, cfg, iids).catch((error: unknown): EpicTitle[] => {
    errors.push({ task: 'epics', error: errorText(error) })
    return []
  })
  return { me, tasks: groupMrs({ mrs, epics }, cfg), truncated: list.truncated, errors }
}

/** One MR as GitLab has it now, after a write touched it; null when it is gone or outside the flow projects. */
export async function loadReviewMr(
  host: string,
  cfg: PruebasConfig,
  ref: { projectPath: string; iid: number }
): Promise<ReviewMr | null> {
  const mr = await loadGroupMr(host, ref.projectPath, ref.iid)
  return mr && cfg.flowProjectIds.includes(mr.projectId) ? toReviewMr(mr, cfg) : null
}
