import { describe, expect, it } from 'vitest'
import {
  toMentionRow,
  toNote,
  toTaskDetail,
  toTaskRow,
  toWorkItems,
  workItemKey
} from './tareas-map'

const issue = {
  id: 900,
  iid: 12,
  title: 'Fix login',
  web_url: 'https://h/g/p/-/issues/12',
  labels: ['bug', 5, 'qa'],
  updated_at: '2026-11-02T10:00:00Z',
  references: { full: 'g/p#12' }
}

describe('toTaskRow', () => {
  it('maps an issue and drops labels that are not text', () => {
    expect(toTaskRow(issue, 'issue')).toEqual({
      id: 'issue:900',
      kind: 'issue',
      iid: 12,
      title: 'Fix login',
      project: 'g/p',
      url: 'https://h/g/p/-/issues/12',
      labels: ['bug', 'qa'],
      updatedAt: '2026-11-02T10:00:00Z',
      epic: null
    })
  })
  it('uses the url when the references are missing', () => {
    expect(toTaskRow({ ...issue, references: undefined }, 'issue')?.project).toBe('g/p')
  })
  it('is null without an id, a url or an object', () => {
    expect(toTaskRow({ ...issue, id: undefined }, 'issue')).toBeNull()
    expect(toTaskRow({ ...issue, web_url: '' }, 'issue')).toBeNull()
    expect(toTaskRow('x', 'issue')).toBeNull()
  })
})

const todo = {
  id: 55,
  action_name: 'mentioned',
  target_type: 'Issue',
  target: { title: 'Look at this', iid: 3 },
  target_url: 'https://h/g/p/-/issues/3#note_9',
  project: { path_with_namespace: 'g/p' },
  author: { username: 'ana' },
  updated_at: '2026-11-02T10:00:00Z'
}

describe('toMentionRow', () => {
  it('maps a todo', () => {
    expect(toMentionRow(todo)).toEqual({
      todoId: 55,
      action: 'mentioned',
      targetType: 'Issue',
      title: 'Look at this',
      project: 'g/p',
      url: 'https://h/g/p/-/issues/3#note_9',
      author: 'ana',
      updatedAt: '2026-11-02T10:00:00Z'
    })
  })
  it('survives a todo without target, author or project', () => {
    const row = toMentionRow({ id: 1, action_name: 'mentioned', target_url: 'https://h/x' })
    expect(row).toMatchObject({ todoId: 1, title: '', project: '', author: null })
  })
  it('is null without an id or a url', () => {
    expect(toMentionRow({ ...todo, id: 0 })).toBeNull()
    expect(toMentionRow({ ...todo, target_url: '' })).toBeNull()
    expect(toMentionRow(null)).toBeNull()
  })
})

describe('toNote', () => {
  const note = { id: 1, body: 'hello', system: false, author: { username: 'bo' }, created_at: 't' }
  it('maps a human note', () => {
    expect(toNote(note)).toEqual({ id: 1, author: 'bo', body: 'hello', createdAt: 't' })
  })
  it('drops system notes and empty ones', () => {
    expect(toNote({ ...note, system: true })).toBeNull()
    expect(toNote({ ...note, body: '   ' })).toBeNull()
    expect(toNote(7)).toBeNull()
  })
})

describe('toTaskDetail', () => {
  it('builds the detail from the issue and its notes', () => {
    const detail = toTaskDetail(
      {
        title: 'T',
        state: 'opened',
        description: 'D',
        author: { username: 'ana' },
        labels: ['a'],
        assignees: [{ username: 'bo' }, {}],
        web_url: 'https://h/g/p/-/issues/1'
      },
      [
        { id: 1, body: 'x', author: { username: 'bo' } },
        { id: 2, body: 'y', system: true }
      ]
    )
    expect(detail).toMatchObject({
      title: 'T',
      state: 'opened',
      description: 'D',
      author: 'ana',
      labels: ['a'],
      assignees: ['bo'],
      url: 'https://h/g/p/-/issues/1'
    })
    expect(detail.notes.map((note) => note.id)).toEqual([1])
  })
  it('tolerates an issue with nothing in it', () => {
    expect(toTaskDetail(null, [])).toMatchObject({ title: '', description: '', notes: [] })
  })
})

describe('review findings', () => {
  const mr = {
    ...issue,
    id: 7,
    web_url: 'https://h/g/p/-/merge_requests/12',
    references: { full: 'g/p!12' }
  }
  it('reads the project of a merge request without its !number', () => {
    expect(toTaskRow(mr, 'mr')).toMatchObject({ id: 'mr:7', project: 'g/p', kind: 'mr' })
  })
  it('needs the iid as well as the id and the url', () => {
    expect(toTaskRow({ ...issue, iid: 0 }, 'issue')).toBeNull()
  })
})

const EPICS = 'g/epics'
const hierarchy = (parent: unknown): unknown => ({ type: 'HIERARCHY', parent })
const labels = (...nodes: unknown[]): unknown => ({ type: 'LABELS', labels: { nodes } })
const epicParent = (iid: string, fullPath = EPICS): unknown => ({
  iid,
  title: `Epic ${iid}`,
  webUrl: `https://h/${fullPath}/-/issues/${iid}`,
  namespace: { fullPath }
})
// Trimmed from the real answer (2026-12-03) to `p0: project(fullPath: "g/api") … p1: project(fullPath: "g/epics") … p2: project(fullPath: "g/gone")`.
const answer = {
  p0: {
    workItems: {
      nodes: [
        {
          iid: '553',
          title: 'PDF del informe',
          webUrl: 'https://h/g/api/-/work_items/553',
          widgets: [hierarchy(epicParent('401')), labels()]
        },
        {
          iid: '12',
          title: 'Other parent',
          webUrl: 'https://h/g/api/-/work_items/12',
          widgets: [hierarchy(epicParent('9', 'g/other')), labels()]
        },
        { iid: '', widgets: [] }
      ]
    }
  },
  p1: {
    workItems: {
      nodes: [
        {
          iid: '401',
          title: 'Epic 401',
          webUrl: 'https://h/g/epics/-/issues/401',
          widgets: [
            hierarchy(null),
            labels(
              { title: 'enhancement', color: '#C8B8A9', textColor: '#1F1E24' },
              { title: '', color: '#000000', textColor: '#FFFFFF' }
            )
          ]
        }
      ]
    }
  },
  p2: null
}
const aliases = { p0: 'g/api', p1: EPICS, p2: 'g/gone' }

describe('toWorkItems', () => {
  it('points each item at its epic and keeps its labels with their colours', () => {
    const items = toWorkItems(aliases, answer, EPICS)
    expect(items.get(workItemKey('g/api', 553))).toEqual({
      title: 'PDF del informe',
      url: 'https://h/g/api/-/work_items/553',
      labels: [],
      parent: { iid: 401, title: 'Epic 401', url: 'https://h/g/epics/-/issues/401' }
    })
    expect(items.get(workItemKey(EPICS, 401))).toEqual({
      title: 'Epic 401',
      url: 'https://h/g/epics/-/issues/401',
      labels: [{ name: 'enhancement', color: { background: '#C8B8A9', text: '#1F1E24' } }],
      parent: null
    })
  })
  it('ignores a parent outside the epics project, a nameless label and a node without iid', () => {
    const items = toWorkItems(aliases, answer, EPICS)
    expect(items.get(workItemKey('g/api', 12))?.parent).toBeNull()
    expect(items.size).toBe(3)
  })
  it('skips an alias GitLab answered with null and survives junk', () => {
    expect(toWorkItems(aliases, answer, EPICS).has(workItemKey('g/gone', 1))).toBe(false)
    expect(toWorkItems(aliases, null, EPICS).size).toBe(0)
    expect(toWorkItems({ p0: 'g/api' }, { p0: 'junk' }, EPICS).size).toBe(0)
  })
})
