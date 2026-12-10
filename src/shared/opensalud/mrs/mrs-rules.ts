import type { MrLocator, ReviewConfig } from './mrs-types'

const MR_PATH = /^\/(.+?)\/-\/merge_requests\/(\d+)$/

/** Host, project path and iid from an MR web url; null for anything else. */
export function mrLocator(url: string): MrLocator | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  const match = MR_PATH.exec(parsed.pathname)
  if (!match) {
    return null
  }
  return { host: parsed.host, projectPath: match[1], iid: Number(match[2]) }
}

/** States where an MR can no longer be approved, edited or re-assigned. */
export const isClosedState = (state: string): boolean =>
  state === 'closed' || state === 'merged' || state === 'locked'

export const approvedByMe = (
  users: readonly { username?: string | null }[],
  me: string | null
): boolean => !!me && users.some((user) => user.username === me)

/** A review needs an MR url and a branch of the same repository (a fork has no `origin/<branch>` locally). */
export const reviewable = (item: {
  url: string
  branchName?: string
  isCrossRepository?: boolean
}): boolean => !!item.branchName && !item.isCrossRepository && mrLocator(item.url) !== null

export function reviewPrompt(
  config: ReviewConfig,
  projectPath: string,
  mr: { url: string; iid: number }
): string {
  const template = config.byProject[projectPath] ?? config.default
  return template.replaceAll('{url}', mr.url).replaceAll('{iid}', String(mr.iid))
}
