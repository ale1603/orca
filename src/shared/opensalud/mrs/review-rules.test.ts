import { describe, expect, it } from 'vitest'
import type { PruebasConfig } from '../opensalud-config'
import { GROUP_MRS_PAGE } from './group-mrs.fixture'
import { parseGroupMrs } from './group-mrs-parse'
import {
  forReview,
  groupMrs,
  mine,
  replaceMr,
  reviewerChange,
  reviewState,
  summarizeBatch,
  taskProgress,
  toReviewMr,
  type EpicTitle
} from './review-rules'
import type { ReviewBoard, ReviewMr } from './review-types'

const cfg: PruebasConfig = {
  group: 'grp',
  epicsProjectId: 1,
  flowProjectIds: [2, 3],
  cycleLabels: ['to-review', 'reviewing', 'to-fix'],
  labels: {
    pendiente: 'to-review',
    probando: 'reviewing',
    devuelta: 'to-fix',
    listaParaMergear: 'to-merge',
    enPruebas: 'in-pruebas'
  },
  targetBranch: 'development',
  pipelineRef: 'master',
  hotfixBranchPrefix: 'hotfix/',
  noDevLabel: 'no-dev',
  qaLabelPrefix: 'QA: ',
  epicJobs: {
    probar: 'e-probar',
    validar: 'e-validar',
    devolver: 'e-devolver',
    mergear: 'e-mergear'
  },
  mrJobs: { probar: 'm-probar', deploy: ['m-deploy'], validar: 'm-validar' }
}

const mr = (over: Partial<ReviewMr>): ReviewMr => ({
  projectId: 2,
  iid: 1,
  repo: 'api',
  title: 'M',
  description: '',
  branch: 'b',
  targetBranch: 'development',
  labels: [],
  draft: false,
  url: 'https://x/grp/api/-/merge_requests/1',
  author: 'ana',
  reviewer: null,
  reviewerId: null,
  approvedBy: [],
  createdAt: '2026-12-01T09:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  gate: 'sin-probar',
  ...over
})

const web = (iid: number, over: Partial<ReviewMr> = {}): ReviewMr =>
  mr({ projectId: 3, iid, repo: 'web', url: `https://x/grp/web/-/merge_requests/${iid}`, ...over })

const epic = (iid: number, title: string): EpicTitle => ({
  iid,
  title,
  url: `https://x/grp/epics/-/issues/${iid}`
})

describe('groupMrs by epic', () => {
  it('puts the MRs that cite an epic on its task, titled from the epics list', () => {
    const tasks = groupMrs(
      {
        mrs: [mr({ description: 'Closes epics#7' }), web(2, { title: 'x epics#7' })],
        epics: [epic(7, 'Login')]
      },
      cfg
    )
    expect(tasks).toHaveLength(1)
    expect(tasks[0]).toMatchObject({
      key: 'epic:7',
      kind: 'epic',
      ref: '#7',
      title: 'Login',
      epicIid: 7
    })
    expect(tasks[0].mrs).toHaveLength(2)
  })

  it('titles an epic that is not in the list as Epic #N', () => {
    const [task] = groupMrs({ mrs: [mr({ description: 'epics#9' })], epics: [] }, cfg)
    expect(task).toMatchObject({ key: 'epic:9', title: 'Epic #9', url: '' })
  })

  it('files an MR that cites two epics under the smaller one', () => {
    const [task] = groupMrs({ mrs: [mr({ description: 'epics#9 and epics#4' })], epics: [] }, cfg)
    expect(task.key).toBe('epic:4')
  })

  it('orders epics by number, newest first', () => {
    const tasks = groupMrs(
      {
        mrs: [mr({ iid: 1, description: 'epics#3' }), mr({ iid: 2, description: 'epics#8' })],
        epics: []
      },
      cfg
    )
    expect(tasks.map((task) => task.key)).toEqual(['epic:8', 'epic:3'])
  })
})

describe('groupMrs without an epic', () => {
  it('joins MRs that cite each other, in either direction', () => {
    const tasks = groupMrs(
      { mrs: [mr({ iid: 1, description: 'Companion: web!2' }), web(2)], epics: [] },
      cfg
    )
    expect(tasks).toHaveLength(1)
    expect(tasks[0]).toMatchObject({ key: 'group:2!1', kind: 'group', ref: 'api!1' })
    expect(tasks[0].mrs).toHaveLength(2)
  })

  it('joins by the other MR url', () => {
    const tasks = groupMrs(
      { mrs: [mr({ description: 'see https://x/grp/web/-/merge_requests/2' }), web(2)], epics: [] },
      cfg
    )
    expect(tasks).toHaveLength(1)
  })

  it('does not mistake a longer repo name or a longer iid for a citation', () => {
    const tasks = groupMrs(
      { mrs: [mr({ iid: 1, description: 'myweb!2 and web!20' }), web(2)], epics: [] },
      cfg
    )
    expect(tasks.map((task) => task.kind)).toEqual(['mr', 'mr'])
  })

  it('keeps a lone MR as its own task and orders loose tasks by newest update', () => {
    const tasks = groupMrs(
      {
        mrs: [
          mr({ iid: 1, updatedAt: '2026-12-01T08:00:00Z' }),
          web(2, { updatedAt: '2026-12-01T09:00:00Z' })
        ],
        epics: []
      },
      cfg
    )
    expect(tasks.map((task) => task.key)).toEqual(['mr:3!2', 'mr:2!1'])
  })

  it('lists epics before loose tasks', () => {
    const tasks = groupMrs(
      { mrs: [mr({ iid: 1 }), web(2, { description: 'epics#5' })], epics: [] },
      cfg
    )
    expect(tasks.map((task) => task.kind)).toEqual(['epic', 'mr'])
  })
})

describe('mine and forReview', () => {
  const task = groupMrs(
    {
      mrs: [
        mr({ iid: 1, author: 'ana', description: 'epics#7' }),
        web(2, { author: 'luis', description: 'epics#7' }),
        web(3, { author: 'luis', draft: true, description: 'epics#7' })
      ],
      epics: []
    },
    cfg
  )

  it('mine keeps only my MRs and counts the rest as hidden', () => {
    const [view] = mine(task, 'ana')
    expect(view.mrs.map((item) => item.iid)).toEqual([1])
    expect(view.hidden).toBe(2)
    expect(mine(task, 'zoe')).toEqual([])
  })

  it('forReview keeps foreign MRs that are not drafts and never my own', () => {
    const [view] = forReview(task, 'ana')
    expect(view.mrs.map((item) => item.iid)).toEqual([2])
    expect(view.hidden).toBe(2)
    expect(forReview(task, 'luis')).toHaveLength(1)
    expect(forReview(task, 'luis')[0].mrs.map((item) => item.iid)).toEqual([1])
  })
})

describe('toReviewMr', () => {
  const [withPipeline, draft, bare] = parseGroupMrs(GROUP_MRS_PAGE.data).mrs
  const flow: PruebasConfig = {
    ...cfg,
    mrJobs: {
      probar: 'probar-tarea-en-desarrollo',
      deploy: ['desplegar-en-dev', 'desplegar-en-dev-mx'],
      validar: 'validar-tarea-para-mergear'
    }
  }

  it('takes reviewer, approvals, dates and the gate from the shared list', () => {
    expect(toReviewMr(withPipeline, flow)).toEqual({
      projectId: 11,
      iid: 1077,
      repo: 'launcher',
      title: 'MR 0 epics#300',
      description: 'Tarea: #40 (epic grp/epics#300). Closes #40',
      branch: 'features/40-x',
      targetBranch: 'development',
      labels: ['QA: tester'],
      draft: false,
      url: 'https://gitlab.example.com/grp/launcher/-/merge_requests/1077',
      author: 'dev0',
      reviewer: 'rev0',
      reviewerId: 53,
      approvedBy: ['appr0'],
      createdAt: '2026-11-30T12:06:29Z',
      updatedAt: '2026-12-03T11:49:46Z',
      gate: 'dev-fallo'
    })
  })

  it('reads the gate of every state: not pressed, no pipeline, on dev, validated', () => {
    expect(toReviewMr(draft, flow).gate).toBe('sin-probar')
    expect(toReviewMr(draft, flow).reviewer).toBeNull()
    expect(toReviewMr(bare, flow).gate).toBe('sin-pipeline')
    const job = (name: string, status: string) => ({
      id: 1,
      name,
      status,
      allowFailure: false,
      manual: false
    })
    const pipeline = (jobs: ReturnType<typeof job>[]) => ({
      ...withPipeline,
      headPipeline: { id: 1, status: 'running', jobs }
    })
    expect(
      toReviewMr(
        pipeline([
          job('probar-tarea-en-desarrollo', 'success'),
          job('desplegar-en-dev', 'success')
        ]),
        flow
      ).gate
    ).toBe('en-dev')
    expect(toReviewMr(pipeline([job('desplegar-en-dev', 'running')]), flow).gate).toBe('en-dev')
    expect(toReviewMr(pipeline([job('validar-tarea-para-mergear', 'success')]), flow).gate).toBe(
      'validada'
    )
    expect(toReviewMr(pipeline([job('probar-tarea-en-desarrollo', 'failed')]), flow).gate).toBe(
      'dev-fallo'
    )
  })
})

describe('groupMrs with siblings that cite an MR of an epic', () => {
  it('hangs on the epic an MR that only cites a sibling which cites the epic, in either direction', () => {
    const tasks = groupMrs(
      {
        mrs: [
          mr({ iid: 1, description: 'epics#7' }),
          web(2, { description: 'companion of api!1' })
        ],
        epics: []
      },
      cfg
    )
    expect(tasks).toHaveLength(1)
    expect(tasks[0].key).toBe('epic:7')
    expect(tasks[0].mrs.map((item) => item.iid).sort()).toEqual([1, 2])
    const reversed = groupMrs(
      {
        mrs: [mr({ iid: 1, description: 'see web!2' }), web(2, { description: 'epics#7' })],
        epics: []
      },
      cfg
    )
    expect(reversed.map((task) => task.key)).toEqual(['epic:7'])
  })

  it('orders the MRs of a task newest first, in every view', () => {
    const [task] = groupMrs(
      {
        mrs: [
          mr({ iid: 1, description: 'epics#7', updatedAt: '2026-12-01T09:00:00Z' }),
          web(2, { description: 'epics#7', updatedAt: '2026-12-03T09:00:00Z' }),
          mr({ iid: 3, description: 'epics#7', updatedAt: '2026-12-02T09:00:00Z' })
        ],
        epics: []
      },
      cfg
    )
    expect(task.mrs.map((item) => item.iid)).toEqual([2, 3, 1])
    expect(forReview([task], 'zoe')[0].mrs.map((item) => item.iid)).toEqual([2, 3, 1])
  })
})

describe('replaceMr', () => {
  const board: ReviewBoard = {
    me: { id: 1, username: 'ana' },
    tasks: groupMrs(
      {
        mrs: [mr({ iid: 1, description: 'epics#7' }), web(2, { description: 'epics#7' })],
        epics: []
      },
      cfg
    ),
    truncated: false,
    errors: []
  }

  it('swaps one MR and leaves the rest', () => {
    const fresh: ReviewMr = web(2, { description: 'epics#7', draft: true, reviewer: 'luis' })
    const next = replaceMr(board, fresh)
    expect(next.tasks[0].mrs.find((item) => item.iid === 2)).toEqual(fresh)
    expect(next.tasks[0].mrs.find((item) => item.iid === 1)).toEqual(
      board.tasks[0].mrs.find((item) => item.iid === 1)
    )
    expect(next.me).toEqual(board.me)
    expect(board.tasks[0].mrs.find((item) => item.iid === 2)?.draft).toBe(false)
  })

  it('changes nothing for an MR that is not on the board', () => {
    expect(replaceMr(board, web(9))).toEqual(board)
  })
})

describe('reviewState', () => {
  it('ranks my approval over anyone else approval over the reviewer over nothing', () => {
    expect(reviewState(mr({ approvedBy: ['luis', 'ana'] }), 'ana')).toBe('approved-by-me')
    expect(reviewState(mr({ approvedBy: ['luis'], reviewer: 'ana' }), 'ana')).toBe('approved')
    expect(reviewState(mr({ reviewer: 'ana' }), 'ana')).toBe('reviewing-me')
    expect(reviewState(mr({ reviewer: 'luis' }), 'ana')).toBe('reviewing')
    expect(reviewState(mr({}), 'ana')).toBe('unassigned')
  })
})

describe('taskProgress', () => {
  it('counts approved MRs over all of them, drafts included', () => {
    const [task] = groupMrs(
      {
        mrs: [
          mr({ iid: 1, description: 'epics#7', approvedBy: ['luis'] }),
          mr({ iid: 2, description: 'epics#7', draft: true }),
          mr({ iid: 3, description: 'epics#7' })
        ],
        epics: []
      },
      cfg
    )
    expect(taskProgress(task)).toEqual({ approved: 1, total: 3 })
  })
})

describe('reviewerChange', () => {
  const me = { id: 5, username: 'ana' }
  it('assigns when free or already mine', () => {
    expect(reviewerChange({ reviewer: null }, me, false)).toEqual({ ok: true, reviewerIds: [5] })
    expect(reviewerChange({ reviewer: 'ana' }, me, false)).toEqual({ ok: true, reviewerIds: [5] })
  })
  it('refuses to take over another reviewer unless asked', () => {
    expect(reviewerChange({ reviewer: 'luis' }, me, false)).toEqual({
      ok: false,
      reason: 'taken',
      by: 'luis'
    })
    expect(reviewerChange({ reviewer: 'luis' }, me, true)).toEqual({ ok: true, reviewerIds: [5] })
  })
})

describe('summarizeBatch', () => {
  it('says how many of a batch failed', () => {
    expect(summarizeBatch([{ ok: true }, { ok: true }])).toEqual({
      done: 2,
      failed: 0,
      message: null
    })
    expect(
      summarizeBatch([
        { ok: true },
        { ok: false, message: 'forbidden' },
        { ok: false, message: 'gone' }
      ])
    ).toEqual({ done: 1, failed: 2, message: 'forbidden' })
  })
})
