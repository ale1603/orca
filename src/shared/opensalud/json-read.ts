// Tolerant readers for JSON that GitLab (or the renderer) hands over: a wrong or missing field becomes an empty value, never a throw.
export type Json = Record<string, unknown>

export const isJson = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
export const str = (value: unknown): string => (typeof value === 'string' ? value : '')
export const num = (value: unknown): number => (typeof value === 'number' ? value : 0)
/** GraphQL sends iids as text. */
export const iidOf = (value: unknown): number => Number(str(value)) || 0
export const bool = (value: unknown): boolean => value === true
export const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
export const jsonList = (value: unknown): Json[] =>
  Array.isArray(value) ? value.filter(isJson) : []
export const field = (value: unknown, key: string): unknown =>
  isJson(value) ? value[key] : undefined
/** Untrusted input as a record: anything that is not an object reads as empty. */
export const asRecord = (value: unknown): Json => (isJson(value) ? value : {})

/** Pages in order, up to the first short one; if every page is full the list may go on, so it is `truncated`. */
export function joinPages(
  batches: unknown[][],
  pageSize: number
): { rows: Json[]; truncated: boolean } {
  const rows: Json[] = []
  for (const batch of batches) {
    rows.push(...batch.filter(isJson))
    if (batch.length < pageSize) {
      return { rows, truncated: false }
    }
  }
  return { rows, truncated: true }
}

/**
 * The page to ask for after `page`: the one `x-next-page` names, or `page + 1` when a full page came with the header
 * stripped by a proxy; null when the list ended (empty header, short page, no rows). A header that is not `page + 1`
 * also ends the list: skipping would hide rows.
 */
export function nextPage(
  header: string | undefined,
  page: number,
  rowCount: number,
  pageSize: number
): number | null {
  if (rowCount === 0) {
    return null
  }
  if (header !== undefined && header.trim() !== '') {
    return Number(header.trim()) === page + 1 ? page + 1 : null
  }
  return header === '' || rowCount < pageSize ? null : page + 1
}
