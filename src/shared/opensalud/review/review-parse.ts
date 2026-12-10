// What comes from the renderer is not trusted: the host must be the configured one, SHAs and lines are checked here.
import { asRecord } from '../json-read'
import { parseDetailRef } from '../tareas/tareas-parse'
import type { NewDraftPosition } from './review-types'

const SHA = /^[0-9a-f]{40}$/
const MAX_NOTE = 10_000
const MAX_PATH = 1000

const isLine = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0
const isPositiveId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0
// File names go in the JSON body, never in a URL; a control character is the only thing refused.
const isPath = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= MAX_PATH &&
  [...value].every((char) => char.charCodeAt(0) >= 32)

function noteOf(value: unknown): string {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text === '' || text.length > MAX_NOTE) {
    throw new Error('Invalid note')
  }
  return text
}

function positionOf(value: unknown): NewDraftPosition | null {
  if (value === undefined || value === null) {
    return null
  }
  const at = asRecord(value)
  const { baseSha, startSha, headSha, oldPath, newPath } = at
  const oldLine = at.oldLine ?? null
  const newLine = at.newLine ?? null
  if (
    ![baseSha, startSha, headSha].every((sha) => typeof sha === 'string' && SHA.test(sha)) ||
    !isPath(oldPath) ||
    !isPath(newPath) ||
    !(oldLine === null || isLine(oldLine)) ||
    !(newLine === null || isLine(newLine)) ||
    (oldLine === null && newLine === null) ||
    typeof baseSha !== 'string' ||
    typeof startSha !== 'string' ||
    typeof headSha !== 'string'
  ) {
    throw new Error('Invalid position')
  }
  return { baseSha, startSha, headSha, oldPath, newPath, oldLine, newLine }
}

export function parseDraftCreate(
  value: unknown,
  host: string
): { projectPath: string; iid: number; note: string; position: NewDraftPosition | null } {
  const ref = parseDetailRef(value, host)
  const input = asRecord(value)
  return { ...ref, note: noteOf(input.note), position: positionOf(input.position) }
}

export function parseDraftRef(
  value: unknown,
  host: string
): { projectPath: string; iid: number; draftId: number } {
  const ref = parseDetailRef(value, host)
  const { draftId } = asRecord(value)
  if (!isPositiveId(draftId)) {
    throw new Error('Invalid draft')
  }
  return { ...ref, draftId }
}

export function parseDraftUpdate(
  value: unknown,
  host: string
): { projectPath: string; iid: number; draftId: number; note: string } {
  const ref = parseDraftRef(value, host)
  return { ...ref, note: noteOf(asRecord(value).note) }
}
