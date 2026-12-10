import { describe, expect, it } from 'vitest'
import { commentTarget, groupByFolder, parseUnifiedDiff, type FolderNode } from './review-diff'

const lines = (diff: string): string[] =>
  parseUnifiedDiff(diff).map((l) => `${l.kind}:${l.oldLine ?? '-'}:${l.newLine ?? '-'}:${l.text}`)

describe('parseUnifiedDiff', () => {
  it('numbers context, deleted and added lines on their own side', () => {
    expect(lines('@@ -1,3 +1,4 @@\n a\n-b\n+B\n+c\n d')).toEqual([
      'hunk:-:-:@@ -1,3 +1,4 @@',
      'context:1:1:a',
      'del:2:-:b',
      'add:-:2:B',
      'add:-:3:c',
      'context:3:4:d'
    ])
  })
  it('accepts a header without counts', () => {
    expect(lines('@@ -5 +5 @@\n-x\n+y')).toEqual(['hunk:-:-:@@ -5 +5 @@', 'del:5:-:x', 'add:-:5:y'])
  })
  it('restarts the counters at every hunk', () => {
    expect(lines('@@ -1,1 +1,1 @@\n a\n@@ -10,1 +20,1 @@\n b')).toEqual([
      'hunk:-:-:@@ -1,1 +1,1 @@',
      'context:1:1:a',
      'hunk:-:-:@@ -10,1 +20,1 @@',
      'context:10:20:b'
    ])
  })
  it('keeps the function context text of a header and still reads its numbers', () => {
    expect(lines('@@ -10,2 +10,2 @@ function foo()\n x')[1]).toBe('context:10:10:x')
  })
  it('does not count the "no newline" marker on either side', () => {
    expect(lines('@@ -1,2 +1,2 @@\n-a\n\\ No newline at end of file\n+b\n c')).toEqual([
      'hunk:-:-:@@ -1,2 +1,2 @@',
      'del:1:-:a',
      'meta:-:-:\\ No newline at end of file',
      'add:-:1:b',
      'context:2:2:c'
    ])
  })
  it('reads a new file and a deleted file', () => {
    expect(lines('@@ -0,0 +1,2 @@\n+a\n+b')).toEqual([
      'hunk:-:-:@@ -0,0 +1,2 @@',
      'add:-:1:a',
      'add:-:2:b'
    ])
    expect(lines('@@ -1,2 +0,0 @@\n-a\n-b')).toEqual([
      'hunk:-:-:@@ -1,2 +0,0 @@',
      'del:1:-:a',
      'del:2:-:b'
    ])
  })
  it('reads an empty line inside a hunk as an empty context line', () => {
    expect(lines('@@ -1,2 +1,2 @@\n a\n\n b')).toContain('context:2:2:')
  })
  it('drops the carriage return of CRLF files', () => {
    expect(parseUnifiedDiff('@@ -1 +1 @@\r\n+a\r').at(-1)?.text).toBe('a')
  })
  it('is empty for no diff', () => {
    expect(parseUnifiedDiff('')).toEqual([])
    expect(parseUnifiedDiff(undefined)).toEqual([])
  })
  it('ignores anything before the first hunk', () => {
    expect(lines('--- a/x\n+++ b/x\n@@ -1 +1 @@\n+y').map((l) => l.split(':')[0])).toEqual([
      'meta',
      'meta',
      'hunk',
      'add'
    ])
  })
})

describe('commentTarget', () => {
  const [, context, del, add] = parseUnifiedDiff('@@ -1,2 +1,2 @@\n a\n-b\n+c')
  it('asks for the right side of each kind of line', () => {
    expect(commentTarget(add)).toEqual({ oldLine: null, newLine: 2 })
    expect(commentTarget(del)).toEqual({ oldLine: 2, newLine: null })
    expect(commentTarget(context)).toEqual({ oldLine: 1, newLine: 1 })
  })
  it('refuses headers and markers', () => {
    const all = parseUnifiedDiff('@@ -1 +1 @@\n+a\n\\ No newline at end of file')
    expect(commentTarget(all[0])).toBeNull()
    expect(commentTarget(all[2])).toBeNull()
  })
})

describe('review findings', () => {
  it('does not invent a line after the final line break', () => {
    expect(parseUnifiedDiff('@@ -1 +1 @@\n+a\n').map((l) => l.kind)).toEqual(['hunk', 'add'])
  })
  it('keeps real content that starts with -- or ++ inside a hunk', () => {
    expect(lines('@@ -1,2 +1,2 @@\n--- a comment\n+++ b comment')).toEqual([
      'hunk:-:-:@@ -1,2 +1,2 @@',
      'del:1:-:-- a comment',
      'add:-:1:++ b comment'
    ])
  })
})

const outline = (nodes: FolderNode<{ path: string }>[]): string[] =>
  nodes.flatMap((node) =>
    node.kind === 'file'
      ? [node.name]
      : [`${node.name}/ (${node.fileCount})`, ...outline(node.children).map((row) => `  ${row}`)]
  )

describe('groupByFolder', () => {
  it('puts folders before files, merges single-child folders and counts files', () => {
    const paths = [
      'z.md',
      'src/main/java/B.java',
      'src/main/java/A.java',
      'src/main/App.cs',
      'docs/a/b/c.md'
    ]
    expect(outline(groupByFolder(paths.map((path) => ({ path }))))).toEqual([
      'docs/a/b/ (1)',
      '  c.md',
      'src/main/ (3)',
      '  java/ (2)',
      '    A.java',
      '    B.java',
      '  App.cs',
      'z.md'
    ])
  })
})
