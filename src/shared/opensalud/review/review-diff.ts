import type { DiffLine, LinePosition } from './review-types'

const HUNK = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/

/**
 * A GitLab file diff (the hunks, no file headers) as numbered lines. Added lines count only on the new side,
 * deleted lines only on the old side; the "no newline" marker and anything before the first hunk count on neither.
 */
export function parseUnifiedDiff(diff: string | undefined): DiffLine[] {
  if (!diff) {
    return []
  }
  const out: DiffLine[] = []
  let oldLine = 0
  let newLine = 0
  let inHunk = false
  for (const raw of diff.split('\n')) {
    const text = raw.replace(/\r$/, '')
    const header = HUNK.exec(text)
    if (header) {
      oldLine = Number(header[1])
      newLine = Number(header[2])
      inHunk = true
      out.push({ kind: 'hunk', text, oldLine: null, newLine: null })
    } else if (!inHunk || text.startsWith('\\')) {
      out.push({ kind: 'meta', text, oldLine: null, newLine: null })
    } else if (text.startsWith('+')) {
      out.push({ kind: 'add', text: text.slice(1), oldLine: null, newLine: newLine++ })
    } else if (text.startsWith('-')) {
      out.push({ kind: 'del', text: text.slice(1), oldLine: oldLine++, newLine: null })
    } else {
      // A context line starts with a space; some tools strip it from empty lines.
      out.push({ kind: 'context', text: text.slice(1), oldLine: oldLine++, newLine: newLine++ })
    }
  }
  // The split of a diff that ends with a line break leaves one empty tail that is not a line.
  const last = out.at(-1)
  return last?.kind === 'context' && last.text === '' && diff.endsWith('\n')
    ? out.slice(0, -1)
    : out
}

export type FolderNode<T> =
  | { kind: 'file'; name: string; entry: T }
  | { kind: 'folder'; name: string; children: FolderNode<T>[]; fileCount: number }

type Folder<T> = Extract<FolderNode<T>, { kind: 'folder' }>

const byName = <T>(a: FolderNode<T>, b: FolderNode<T>): number =>
  a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'folder' ? -1 : 1

function sortAndCollapse<T>(folder: Folder<T>): void {
  folder.children.sort(byName)
  for (const child of folder.children) {
    if (child.kind !== 'folder') {
      continue
    }
    // A folder whose only content is another folder shows as one row, like GitLab: `src/main/java`.
    while (child.children.length === 1 && child.children[0].kind === 'folder') {
      const only = child.children[0]
      child.name = `${child.name}/${only.name}`
      child.children = only.children
    }
    sortAndCollapse(child)
  }
}

/** The changed files as GitLab's file tree: folders first, then files, each in name order, single-child folders merged. */
export function groupByFolder<T extends { path: string }>(entries: T[]): FolderNode<T>[] {
  const root: Folder<T> = { kind: 'folder', name: '', children: [], fileCount: 0 }
  for (const entry of entries) {
    const parts = entry.path.split('/')
    const name = parts.pop() ?? entry.path
    let folder = root
    folder.fileCount += 1
    for (const part of parts) {
      let next = folder.children.find(
        (child): child is Folder<T> => child.kind === 'folder' && child.name === part
      )
      if (!next) {
        next = { kind: 'folder', name: part, children: [], fileCount: 0 }
        folder.children.push(next)
      }
      next.fileCount += 1
      folder = next
    }
    folder.children.push({ kind: 'file', name, entry })
  }
  sortAndCollapse(root)
  return root.children
}

/** What a comment on this line attaches to; headers and markers cannot be commented. */
export function commentTarget(line: DiffLine): LinePosition | null {
  if (line.kind === 'add') {
    return { oldLine: null, newLine: line.newLine }
  }
  if (line.kind === 'del') {
    return { oldLine: line.oldLine, newLine: null }
  }
  return line.kind === 'context' ? { oldLine: line.oldLine, newLine: line.newLine } : null
}
