import { describe, expect, it } from 'vitest'
import type { GroupMr } from '../mrs/group-mr-types'
import type { PruebasConfig } from '../opensalud-config'
import { devSlotOf, type DevSlotContext } from './entornos-dev-slot'

const flow: PruebasConfig = {
  group: 'grp',
  epicsProjectId: 5,
  flowProjectIds: [19],
  cycleLabels: ['pendiente'],
  targetBranch: 'development',
  pipelineRef: 'development',
  hotfixBranchPrefix: 'hotfix/',
  noDevLabel: 'no-dev',
  qaLabelPrefix: 'QA: ',
  labels: {
    pendiente: 'pendiente',
    probando: 'probando',
    devuelta: 'devuelta',
    listaParaMergear: null,
    enPruebas: null
  },
  epicJobs: { probar: 'probar', validar: 'validar', devolver: 'devolver', mergear: 'mergear' },
  mrJobs: {
    probar: 'probar-tarea-en-desarrollo',
    deploy: ['desplegar-en-dev', 'desplegar-en-dev-mx'],
    validar: 'validar-tarea-para-mergear'
  }
}
const ctx: DevSlotContext = {
  flow,
  host: 'gitlab.example.com',
  projectId: 19,
  projectPath: 'grp/web'
}

const groupMr = (over: Partial<GroupMr> = {}): GroupMr => ({
  projectId: 19,
  projectPath: 'grp/web',
  iid: 257,
  title: 'Fix login',
  description: 'Closes #40\n\nepics#12',
  draft: false,
  sourceBranch: 'features/40-login',
  targetBranch: 'development',
  diffHeadSha: 'd7e69877',
  url: 'https://gitlab.example.com/grp/web/-/merge_requests/257',
  createdAt: '2026-12-01T09:00:00Z',
  updatedAt: '2026-12-03T15:00:00Z',
  author: 'luis',
  reviewers: [],
  approvedBy: [],
  assignees: [],
  labels: [],
  detailedMergeStatus: 'mergeable',
  conflicts: false,
  headPipeline: { id: 30014, status: 'RUNNING', jobs: [] },
  ...over
})

describe('devSlotOf', () => {
  it('resolves the MR of an MR ref and the task and epic its description cites, from the shared list', () => {
    const holder = { ref: 'refs/merge-requests/257/head', sha: 'd7e69877', pipelineId: 30014 }
    expect(devSlotOf(holder, [groupMr()], ctx)).toEqual({
      branch: 'features/40-login',
      sha: 'd7e69877',
      pipelineId: 30014,
      mr: {
        iid: 257,
        title: 'Fix login',
        url: 'https://gitlab.example.com/grp/web/-/merge_requests/257',
        draft: false,
        pipeline: 'running',
        pipelineId: 30014,
        sha: 'd7e69877',
        author: 'luis'
      },
      task: { iid: 40, url: 'https://gitlab.example.com/grp/web/-/issues/40' },
      epic: { iid: 12, url: 'https://gitlab.example.com/grp/epics/-/issues/12' }
    })
  })
  it('resolves a branch ref by its source branch, only within the same project', () => {
    const other = groupMr({ projectId: 12, projectPath: 'grp/api', iid: 999 })
    const holder = { ref: 'features/40-login', sha: null, pipelineId: null }
    const slot = devSlotOf(holder, [other, groupMr()], ctx)
    expect(slot.mr?.iid).toBe(257)
    expect(slot.pipelineId).toBeNull()
    expect(slot.sha).toBeNull()
  })
  it('keeps the branch and no MR when nothing open deploys that ref', () => {
    const holder = { ref: 'development', sha: 'sha-30076', pipelineId: 30076 }
    expect(devSlotOf(holder, [groupMr()], ctx)).toEqual({
      branch: 'development',
      sha: 'sha-30076',
      pipelineId: 30076,
      mr: null,
      task: null,
      epic: null
    })
  })
  it('reads an MR without head pipeline, sha or citations as such', () => {
    const bare = groupMr({
      description: 'nothing cited',
      sourceBranch: 'chore/tidy',
      diffHeadSha: '',
      headPipeline: null
    })
    const slot = devSlotOf({ ref: 'chore/tidy', sha: 'abc', pipelineId: 1 }, [bare], ctx)
    expect(slot.mr).toMatchObject({ pipeline: null, pipelineId: null, sha: null })
    expect(slot.task).toBeNull()
    expect(slot.epic).toBeNull()
  })
})
