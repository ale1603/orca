import { asRecord, field, num, str } from '../json-read'
import type { DraftNote, DraftPosition } from './review-types'

const line = (value: unknown): number | null =>
  typeof value === 'number' && value > 0 ? value : null

function toPosition(raw: unknown): DraftPosition | null {
  const newPath = str(field(raw, 'new_path'))
  if (!newPath) {
    return null
  }
  return {
    oldPath: str(field(raw, 'old_path')) || null,
    newPath,
    oldLine: line(field(raw, 'old_line')),
    newLine: line(field(raw, 'new_line')),
    headSha: str(field(raw, 'head_sha'))
  }
}

/** A draft note as GitLab lists it; null when it has no id. A position without a path counts as no position. */
export function toDraft(raw: unknown): DraftNote | null {
  const draft = asRecord(raw)
  const id = num(draft.id)
  if (!id) {
    return null
  }
  return { id, note: str(draft.note), position: toPosition(draft.position) }
}
