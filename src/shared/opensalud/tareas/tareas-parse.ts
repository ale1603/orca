// What comes from the renderer is not trusted: the host must be the configured one and every id, path and text is checked here.
import { asRecord } from '../json-read'

const PROJECT_PATH = /^[A-Za-z0-9_][A-Za-z0-9_./-]*$/
const MAX_PATH = 300
const MAX_COMMENT = 10_000

const isPositiveInt = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0

export function parseDetailRef(value: unknown, host: string): { projectPath: string; iid: number } {
  const input = asRecord(value)
  if (input.host !== host) {
    throw new Error('Invalid host')
  }
  const { projectPath, iid } = input
  if (
    typeof projectPath !== 'string' ||
    !PROJECT_PATH.test(projectPath) ||
    projectPath.includes('..') ||
    projectPath.length > MAX_PATH
  ) {
    throw new Error('Invalid project path')
  }
  if (!isPositiveInt(iid)) {
    throw new Error('Invalid iid')
  }
  return { projectPath, iid }
}

export function parseComment(
  value: unknown,
  host: string
): { projectPath: string; iid: number; body: string } {
  const ref = parseDetailRef(value, host)
  const { body } = asRecord(value)
  const text = typeof body === 'string' ? body.trim() : ''
  if (text === '' || text.length > MAX_COMMENT) {
    throw new Error('Invalid comment')
  }
  return { ...ref, body: text }
}

export function parseTodoId(value: unknown): number {
  if (!isPositiveInt(value)) {
    throw new Error('Invalid todo')
  }
  return value
}
