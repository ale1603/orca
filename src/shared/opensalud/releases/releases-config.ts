import { isRefName } from '../pipelines/pipelines-parse'
import type { ReleasesConfig } from './releases-types'

export const DEFAULT_TAG_PATTERN = '^\\d{4}\\.\\d{2}\\.\\d+$'
const DEFAULT_BRANCH = 'development'

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

function compiles(pattern: string): boolean {
  try {
    return new RegExp(pattern) instanceof RegExp
  } catch {
    return false
  }
}

/** Null unless the block can be used as written, so a half-valid block never half-works. */
export function parseReleasesConfig(raw: unknown): ReleasesConfig | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null
  }
  const {
    publishJob,
    tagPattern = DEFAULT_TAG_PATTERN,
    branch = DEFAULT_BRANCH
  } = Object.fromEntries(Object.entries(raw))
  if (!isText(publishJob) || !isText(tagPattern) || !compiles(tagPattern)) {
    return null
  }
  if (typeof branch !== 'string' || !isRefName(branch)) {
    return null
  }
  return { publishJob: publishJob.trim(), tagPattern, branch }
}
