import { describe, expect, it } from 'vitest'
import type { PruebasConfig } from '../opensalud-config'
import {
  epicsProjectPath,
  filterTasks,
  groupByEpic,
  itemLocator,
  mrWorkItem,
  sortByUpdated,
  taskLabels,
  wantedWorkItems,
  workItemBatches
} from './tareas-rules'
import type { TaskRow } from './tareas-types'

const EPICS = 'g/epics'
const cfg: PruebasConfig = {
  group: 'g',
  epicsProjectId: 62,
  flowProjectIds: [1, 2],
  cycleLabels: ['pending check'],
  labels: {
    pendiente: 'pending check',
    probando: 'checking',
    devuelta: 'needs fixing',
    listaParaMergear: null,
    enPruebas: null
  },
  targetBranch: 'development',
  pipelineRef: 'master',
  hotfixBranchPrefix: 'hotfix/',
  noDevLabel: 'sin-dev',
  qaLabelPrefix: 'QA: ',
  epicJobs: { probar: 'probar', validar: 'validar', devolver: 'devolver', mergear: 'mergear' },
  mrJobs: { probar: 'probar-mr', deploy: ['deploy'], validar: 'validar-mr' }
}

describe('itemLocator', () => {
  it('reads an issue url', () => {
    expect(itemLocator('https://gitlab.example.com/g/sub/proj/-/issues/12')).toEqual({
      host: 'gitlab.example.com',
      projectPath: 'g/sub/proj',
      iid: 12,
      kind: 'issue'
    })
  })
  it('treats work_items as issues', () => {
    expect(itemLocator('https://h/g/epics/-/work_items/7')?.kind).toBe('issue')
  })
  it('reads a merge request url', () => {
    expect(itemLocator('https://h/g/p/-/merge_requests/3')).toMatchObject({ kind: 'mr', iid: 3 })
  })
  it('keeps the port in the host', () => {
    expect(itemLocator('https://h:8443/g/p/-/issues/1')?.host).toBe('h:8443')
  })
  it('ignores a query string or a fragment', () => {
    expect(itemLocator('https://h/g/p/-/issues/1?x=1#note_5')?.iid).toBe(1)
  })
  it('is null for anything else', () => {
    expect(itemLocator('https://h/g/p')).toBeNull()
    expect(itemLocator('https://h/groups/g/-/epics/4')).toBeNull()
    expect(itemLocator('https://h/g/p/-/issues/abc')).toBeNull()
    expect(itemLocator('not a url')).toBeNull()
    expect(itemLocator('')).toBeNull()
  })
})

describe('sortByUpdated', () => {
  it('puts the most recently updated first without touching the input', () => {
    const rows = [
      { updatedAt: '2026-11-01T00:00:00Z' },
      { updatedAt: '2026-11-03T00:00:00Z' },
      { updatedAt: '' }
    ]
    expect(sortByUpdated(rows).map((row) => row.updatedAt)).toEqual([
      '2026-11-03T00:00:00Z',
      '2026-11-01T00:00:00Z',
      ''
    ])
    expect(rows[0].updatedAt).toBe('2026-11-01T00:00:00Z')
  })
})

describe('review findings', () => {
  it('sends group work items and epics to the browser, not to a project called groups', () => {
    expect(itemLocator('https://h/groups/g/-/work_items/7')).toBeNull()
    expect(itemLocator('https://h/groups/g/sub/-/issues/7')).toBeNull()
  })
  it('still reads a project whose path merely contains the word groups', () => {
    expect(itemLocator('https://h/g/groups/-/issues/7')).toMatchObject({ projectPath: 'g/groups' })
  })
})

describe('epicsProjectPath', () => {
  it('is the epics project of the flow group, never a literal', () => {
    expect(epicsProjectPath(cfg)).toBe('g/epics')
    expect(epicsProjectPath({ group: 'Other/Sub' })).toBe('Other/Sub/epics')
  })
})

const epicA = { iid: 398, title: 'Epic A', url: `https://h/${EPICS}/-/issues/398` }
const epicB = { iid: 400, title: 'Epic B', url: `https://h/${EPICS}/-/issues/400` }
const task = (iid: number, extra: Partial<TaskRow> = {}): TaskRow => ({
  id: `issue:${iid}`,
  kind: 'issue',
  iid,
  title: `Task ${iid}`,
  project: 'g/api',
  url: `https://h/g/api/-/issues/${iid}`,
  labels: [],
  updatedAt: '2026-11-02T10:00:00Z',
  epic: null,
  ...extra
})

describe('filterTasks', () => {
  const rows = [
    task(1, { labels: ['bug', 'qa'] }),
    task(2, { labels: ['bug'] }),
    task(3, { title: 'Login screen', project: 'g/web' })
  ]
  it('keeps everything without filters', () => {
    expect(filterTasks(rows, { labels: [], text: ' ' })).toHaveLength(3)
  })
  it('requires every chosen label', () => {
    expect(filterTasks(rows, { labels: ['bug'], text: '' }).map((r) => r.iid)).toEqual([1, 2])
    expect(filterTasks(rows, { labels: ['bug', 'qa'], text: '' }).map((r) => r.iid)).toEqual([1])
  })
  it('searches title and project without caring about case', () => {
    expect(filterTasks(rows, { labels: [], text: 'LOGIN' }).map((r) => r.iid)).toEqual([3])
    expect(filterTasks(rows, { labels: [], text: 'g/web' }).map((r) => r.iid)).toEqual([3])
  })
})

describe('taskLabels', () => {
  it('lists each label once, A to Z', () => {
    expect(taskLabels([task(1, { labels: ['qa', 'bug'] }), task(2, { labels: ['bug'] })])).toEqual([
      'bug',
      'qa'
    ])
  })
})

describe('groupByEpic', () => {
  it('puts children under their epic, in the order the epics first appear', () => {
    const groups = groupByEpic(
      [task(1, { epic: epicB }), task(2, { epic: epicA }), task(3, { epic: epicB })],
      EPICS
    )
    expect(groups.map((g) => [g.epic?.iid, g.rows.map((r) => r.iid)])).toEqual([
      [400, [1, 3]],
      [398, [2]]
    ])
  })
  it('uses an assigned epic as its own header and not as a child', () => {
    const own = task(398, { project: EPICS, title: 'Epic A', url: epicA.url })
    const groups = groupByEpic([task(1, { epic: epicA }), own], EPICS)
    expect(groups).toEqual([{ epic: epicA, rows: [task(1, { epic: epicA })] }])
  })
  it('keeps an epic with no children on its own', () => {
    const own = task(400, { project: EPICS, title: 'Epic B', url: epicB.url })
    expect(groupByEpic([own], EPICS)).toEqual([{ epic: epicB, rows: [] }])
  })
  it('treats an epics-project issue that has a parent as a child', () => {
    const nested = task(347, { project: EPICS, epic: epicA })
    expect(groupByEpic([nested], EPICS)).toEqual([{ epic: epicA, rows: [nested] }])
  })
  it('closes with the rows that have no epic, MRs included', () => {
    const mr = task(9, { kind: 'mr', id: 'mr:9', project: EPICS })
    const groups = groupByEpic([task(5), task(1, { epic: epicA }), mr], EPICS)
    expect(groups.map((g) => g.epic?.iid ?? null)).toEqual([398, null])
    expect(groups[1].rows.map((r) => r.id)).toEqual(['issue:5', 'mr:9'])
  })
  it('is empty without rows', () => {
    expect(groupByEpic([], EPICS)).toEqual([])
  })
  it('only the configured epics project makes a row an epic', () => {
    const other = task(398, { project: 'other/epics' })
    expect(groupByEpic([other], EPICS)).toEqual([{ epic: null, rows: [other] }])
  })
})

// Shapes taken from today's `merge_requests?scope=assigned_to_me` answer, anonymised.
describe('mrWorkItem', () => {
  it('prefers the epic the title or description cites, even next to a Closes', () => {
    expect(
      mrWorkItem(
        {
          title: 'feat(kb): búsqueda por contenido',
          description: 'Parte de g/epics#374 (búsqueda). MR hermana: g/api!1015.',
          branch: 'features/kb-busqueda-por-contenido'
        },
        cfg
      )
    ).toEqual({ epicIid: 374, issueIid: null })
    expect(
      mrWorkItem(
        {
          title: 'x',
          description: 'Closes #553\n\nhttps://h/g/epics/-/issues/401',
          branch: 'features/553-pdf'
        },
        cfg
      )
    ).toEqual({ epicIid: 401, issueIid: null })
  })
  it('falls back to the issue the description closes, then to the branch number', () => {
    expect(
      mrWorkItem(
        { title: 'Draft: PDF', description: 'Closes #553', branch: 'features/999-other' },
        cfg
      )
    ).toEqual({ epicIid: null, issueIid: 553 })
    expect(
      mrWorkItem(
        {
          title: 'Draft: PDF',
          description: '**Estado:** borrador.',
          branch: 'features/48-pdf-del-informe'
        },
        cfg
      )
    ).toEqual({ epicIid: null, issueIid: 48 })
  })
  it('links nothing for a hotfix that cites no issue', () => {
    expect(
      mrWorkItem(
        {
          title: 'fix: reabrir el enlace',
          description: '## Problema',
          branch: 'hotfix/video-token-reentry'
        },
        cfg
      )
    ).toEqual({ epicIid: null, issueIid: null })
  })
})

describe('wantedWorkItems', () => {
  it('asks for every assigned issue, the issue each MR closes and the epic each MR cites, once each', () => {
    const wanted = wantedWorkItems(
      [task(1), task(2), task(5, { project: 'g/web' })],
      [
        { row: task(7, { kind: 'mr', id: 'mr:7' }), link: { epicIid: 401, issueIid: null } },
        { row: task(8, { kind: 'mr', id: 'mr:8' }), link: { epicIid: null, issueIid: 2 } },
        {
          row: task(9, { kind: 'mr', id: 'mr:9', project: 'g/web' }),
          link: { epicIid: null, issueIid: 44 }
        },
        { row: task(10, { kind: 'mr', id: 'mr:10' }), link: { epicIid: null, issueIid: null } }
      ],
      EPICS
    )
    expect([...wanted]).toEqual([
      ['g/api', [1, 2]],
      ['g/web', [5, 44]],
      [EPICS, [401]]
    ])
  })
  it('is empty with nothing assigned', () => {
    expect(wantedWorkItems([], [], EPICS).size).toBe(0)
  })
})

describe('workItemBatches', () => {
  it('numbers one alias per project and splits a project past 100 iids', () => {
    const many = Array.from({ length: 250 }, (_, index) => index + 1)
    const batches = workItemBatches(
      new Map([
        ['g/api', many],
        [EPICS, [401]]
      ])
    )
    expect(batches.map((batch) => [batch.alias, batch.project, batch.iids.length])).toEqual([
      ['p0', 'g/api', 100],
      ['p1', 'g/api', 100],
      ['p2', 'g/api', 50],
      ['p3', EPICS, 1]
    ])
    expect(batches[1].iids[0]).toBe(101)
  })
  it('is empty with nothing wanted', () => {
    expect(workItemBatches(new Map())).toEqual([])
  })
})
