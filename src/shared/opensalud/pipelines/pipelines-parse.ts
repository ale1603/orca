// What comes from the renderer is not trusted: every id, kind and ref is checked here, and the project
// must be in the allowed list that main reads from the configuration on each call.
import { asRecord } from '../json-read'
import type {
  JobActionInput,
  JobRef,
  ListQuery,
  PipelineActionInput,
  PipelineRef,
  PipelineScope
} from './pipelines-types'

const MAX_REF = 200
const REF = /^[A-Za-z0-9_][A-Za-z0-9_./-]*$/
const SCOPES: readonly PipelineScope[] = ['all', 'branches', 'tags', 'merge_requests']

/** A branch or tag name that cannot alter a URL: no leading dash, no spaces, no `..`, no query characters. */
export function isRefName(value: string): boolean {
  return REF.test(value) && !value.includes('..') && value.length <= MAX_REF
}

type Input = Record<string, unknown>
const asInput = asRecord
const isPositiveInt = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0

function projectOf(input: Input, allowed: readonly number[]): number {
  const { projectId } = input
  if (!isPositiveInt(projectId) || !allowed.includes(projectId)) {
    throw new Error('Invalid project')
  }
  return projectId
}

function idOf(input: Input, key: string, label: string): number {
  const value = input[key]
  if (!isPositiveInt(value)) {
    throw new Error(`Invalid ${label}`)
  }
  return value
}

export function parseListQuery(value: unknown, allowed: readonly number[]): ListQuery {
  const input = asInput(value)
  const projectId = projectOf(input, allowed)
  const scope = input.scope ?? 'all'
  const found = SCOPES.find((item) => item === scope)
  if (!found) {
    throw new Error('Invalid scope')
  }
  const ref = input.ref ?? ''
  if (typeof ref !== 'string' || (ref !== '' && !isRefName(ref))) {
    throw new Error('Invalid ref')
  }
  return { projectId, scope: found, ref }
}

export function parseProjectRef(value: unknown, allowed: readonly number[]): { projectId: number } {
  return { projectId: projectOf(asInput(value), allowed) }
}

export function parseJobRef(value: unknown, allowed: readonly number[]): JobRef {
  const input = asInput(value)
  return { projectId: projectOf(input, allowed), jobId: idOf(input, 'jobId', 'job') }
}

export function parsePipelineRef(value: unknown, allowed: readonly number[]): PipelineRef {
  const input = asInput(value)
  return {
    projectId: projectOf(input, allowed),
    pipelineId: idOf(input, 'pipelineId', 'pipeline')
  }
}

export function parseJobAction(value: unknown, allowed: readonly number[]): JobActionInput {
  const ref = parseJobRef(value, allowed)
  const { kind } = asInput(value)
  if (kind !== 'play' && kind !== 'retry' && kind !== 'cancel') {
    throw new Error('Invalid action')
  }
  return { ...ref, kind }
}

export function parsePipelineAction(
  value: unknown,
  allowed: readonly number[]
): PipelineActionInput {
  const ref = parsePipelineRef(value, allowed)
  const { kind } = asInput(value)
  if (kind !== 'retry' && kind !== 'cancel') {
    throw new Error('Invalid action')
  }
  return { ...ref, kind }
}
