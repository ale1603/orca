import type { DiffLine, DiffRefs, DraftNote, LinePosition, NewDraftPosition } from './review-types'

/** The position GitLab wants for a comment on `target`: both paths always, only the side(s) that exist. */
export function positionFor(
  file: { path: string; oldPath?: string },
  refs: DiffRefs,
  target: LinePosition
): NewDraftPosition {
  return {
    ...refs,
    oldPath: file.oldPath ?? file.path,
    newPath: file.path,
    oldLine: target.oldLine,
    newLine: target.newLine
  }
}

/** A draft written against an earlier version of the MR: still shown, but its line may have moved. */
export const isOutdated = (draft: DraftNote, headSha: string): boolean =>
  draft.position !== null && draft.position.headSha !== headSha

const lineMatches = (draft: DraftNote, line: DiffLine): boolean => {
  const at = draft.position
  // A draft on a whole file or an image has no line: it belongs to the loose list, not to a header row.
  if (!at || (at.newLine === null && at.oldLine === null)) {
    return false
  }
  return at.newLine !== null
    ? line.newLine === at.newLine && line.kind !== 'del'
    : line.oldLine === at.oldLine && line.kind !== 'add'
}

export type PlacedDrafts = {
  /** The drafts that belong under line `index` of the file at `path`. */
  at: (path: string, index: number) => DraftNote[]
  /** General drafts, drafts on a version of the MR that is not the current one, and drafts whose file or line is gone. */
  unplaced: DraftNote[]
  /** How many drafts sit under the lines of the file at `path`. */
  count: (path: string) => number
}

/**
 * Puts each draft under the diff line it was written for; what has no line stays in `unplaced`. A draft written
 * against another version of the MR (`headSha` known and different) is never put under today's code: its line moved.
 */
export function placeDrafts(
  drafts: DraftNote[],
  files: { path: string; lines: DiffLine[] }[],
  headSha = ''
): PlacedDrafts {
  const placed = new Map<string, DraftNote[]>()
  const counts = new Map<string, number>()
  const unplaced: DraftNote[] = []
  for (const draft of drafts) {
    if (headSha !== '' && isOutdated(draft, headSha)) {
      unplaced.push(draft)
      continue
    }
    const path = draft.position?.newPath
    const file = files.find((candidate) => candidate.path === path)
    const index = file ? file.lines.findIndex((line) => lineMatches(draft, line)) : -1
    if (!file || index < 0) {
      unplaced.push(draft)
      continue
    }
    const key = `${file.path}\u0000${index}`
    placed.set(key, [...(placed.get(key) ?? []), draft])
    counts.set(file.path, (counts.get(file.path) ?? 0) + 1)
  }
  return {
    at: (path, index) => placed.get(`${path}\u0000${index}`) ?? [],
    unplaced,
    count: (path) => counts.get(path) ?? 0
  }
}

/** A new draft's position as GitLab's draft_notes endpoint takes it: only the line number(s) that exist are sent. */
export function toGitLabPosition(at: NewDraftPosition): Record<string, unknown> {
  return {
    position_type: 'text',
    base_sha: at.baseSha,
    start_sha: at.startSha,
    head_sha: at.headSha,
    old_path: at.oldPath,
    new_path: at.newPath,
    ...(at.newLine === null ? {} : { new_line: at.newLine }),
    ...(at.oldLine === null ? {} : { old_line: at.oldLine })
  }
}
