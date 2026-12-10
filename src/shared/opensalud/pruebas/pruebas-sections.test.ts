import { describe, expect, it } from 'vitest'
import type { PruebasConfig } from '../opensalud-config'
import { summarize } from './pruebas-state'
import {
  actionableJobs,
  effectiveState,
  hasHiddenFailure,
  primaryAction,
  sectionOf,
  type Section
} from './pruebas-sections'
import type { PruebasJob, PruebasTask, TaskDetail, TaskState } from './pruebas-types'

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
  mrJobs: { probar: 'm-probar', deploy: ['m-deploy', 'm-deploy-mx'], validar: 'm-validar' }
}

let nextId = 100
const job = (name: string, status: string, projectId: number): PruebasJob => ({
  id: nextId++,
  name,
  stage: 's',
  status,
  allowFailure: false,
  url: null,
  projectId,
  reason: null
})
const epicJob = (name: keyof PruebasConfig['epicJobs'], status: string): PruebasJob =>
  job(cfg.epicJobs[name], status, 1)

const mrRef = {
  projectId: 2,
  iid: 1,
  repo: 'api',
  title: 'm',
  url: 'https://x/m',
  branch: 'b',
  draft: false,
  labels: []
}
const baseTask: PruebasTask = {
  key: 'k',
  kind: 'epic',
  ref: '#10',
  title: 't',
  url: 'u',
  label: 'reviewing',
  labels: [],
  hotfix: false,
  epicIid: 10,
  mrs: [mrRef],
  detail: null
}

const epicTask = (epicJobs: PruebasJob[], mrJobs: PruebasJob[] = []): PruebasTask => {
  const detail: TaskDetail = summarize(
    {
      epicIid: 10,
      epic: { id: 5, status: 'manual', url: 'u', jobs: epicJobs },
      mrs: [{ projectId: 2, iid: 1, draft: false, mergeStatus: null, pipeline: null, jobs: mrJobs }]
    },
    cfg
  )
  return { ...baseTask, detail }
}

const mrTask = (mrJobs: PruebasJob[]): PruebasTask => {
  const detail = summarize(
    {
      epicIid: null,
      epic: null,
      mrs: [{ projectId: 2, iid: 1, draft: false, mergeStatus: null, pipeline: null, jobs: mrJobs }]
    },
    cfg
  )
  return { ...baseTask, kind: 'mr', epicIid: null, detail }
}

describe('sectionOf', () => {
  it.each<[TaskState, Section]>([
    ['probar-ready', 'action'],
    ['validar-ready', 'action'],
    ['mergear-ready', 'action'],
    ['no-pipeline', 'action'],
    ['in-dev', 'action'],
    ['merge-ready', 'action'],
    ['mergeable', 'mergeable'],
    ['probando', 'running'],
    ['validando', 'running'],
    ['mergeando', 'running'],
    ['deploying', 'running'],
    ['merged', 'running'],
    ['unknown', 'running'],
    ['returned', 'waiting'],
    ['draft', 'waiting'],
    ['waiting-draft', 'waiting'],
    ['no-mrs', 'waiting'],
    ['in-pruebas', 'in-pruebas'],
    ['probar-failed', 'error'],
    ['validar-failed', 'error'],
    ['mergear-failed', 'error'],
    ['deploy-failed', 'error'],
    ['validate-failed', 'error'],
    ['canceled', 'error']
  ])('%s -> %s', (state, section) => {
    expect(sectionOf(state)).toBe(section)
  })
})

describe('primaryAction on an epic', () => {
  it('plays probar when it is waiting for a person', () => {
    const task = epicTask([epicJob('probar', 'manual')])
    expect(primaryAction(task, cfg)).toMatchObject({
      type: 'job',
      label: 'probar',
      kind: 'play',
      projectId: 1,
      confirm: null
    })
  })

  it('asks for confirmation to merge', () => {
    const task = epicTask([
      epicJob('probar', 'success'),
      epicJob('validar', 'success'),
      epicJob('mergear', 'manual')
    ])
    expect(primaryAction(task, cfg)).toMatchObject({
      type: 'job',
      label: 'mergear',
      kind: 'play',
      confirm: 'merge'
    })
  })

  it('retries the failed job after a failed validation', () => {
    const task = epicTask([
      epicJob('probar', 'success'),
      epicJob('validar', 'failed'),
      epicJob('mergear', 'manual')
    ])
    expect(primaryAction(task, cfg)).toMatchObject({
      type: 'job',
      label: 'reintentar',
      kind: 'retry'
    })
  })

  it('creates a pipeline when the epic has none or it was canceled', () => {
    const none = { ...epicTask([]), detail: summarize({ epicIid: 10, epic: null, mrs: [] }, cfg) }
    expect(primaryAction(none, cfg)).toEqual({ type: 'newPipeline', epicIid: 10 })
    const canceled = epicTask([epicJob('probar', 'canceled')])
    expect(canceled.detail?.state).toBe('canceled')
    expect(primaryAction(canceled, cfg)).toEqual({ type: 'newPipeline', epicIid: 10 })
  })

  it('retries the deploy job that failed, not the first one configured', () => {
    const failedMx = job('m-deploy-mx', 'failed', 2)
    const task = epicTask(
      [epicJob('probar', 'success'), epicJob('validar', 'manual')],
      [job('m-deploy', 'success', 2), failedMx]
    )
    expect(task.detail?.state).toBe('deploy-failed')
    expect(primaryAction(task, cfg)).toMatchObject({
      type: 'job',
      label: 'reintentar',
      kind: 'retry',
      projectId: 2,
      jobId: failedMx.id
    })
  })

  it('offers nothing while the flow is running', () => {
    expect(primaryAction(epicTask([epicJob('probar', 'running')]), cfg)).toBeNull()
  })

  it('offers nothing while an MR of the task is a draft', () => {
    const detail = summarize(
      {
        epicIid: 10,
        epic: { id: 5, status: 'manual', url: 'u', jobs: [epicJob('probar', 'manual')] },
        mrs: [{ projectId: 2, iid: 1, draft: true, mergeStatus: null, pipeline: null, jobs: [] }]
      },
      cfg
    )
    expect(detail.state).toBe('waiting-draft')
    expect(primaryAction({ ...baseTask, detail }, cfg)).toBeNull()
  })
})

describe('primaryAction on a task without epic', () => {
  it('validates without dev only after confirmation when probar did not succeed', () => {
    // probar never pressed (a failed probar is its own state and offers its retry instead).
    const task = mrTask([
      job('m-probar', 'manual', 2),
      job('m-deploy', 'success', 2),
      job('m-validar', 'manual', 2)
    ])
    expect(primaryAction(task, cfg)).toMatchObject({
      type: 'job',
      label: 'validar',
      kind: 'play',
      confirm: 'no-dev'
    })
  })

  it('opens the MR when it is ready to merge', () => {
    const task = mrTask([job('m-validar', 'success', 2)])
    expect(primaryAction(task, cfg)).toEqual({ type: 'openMr', url: 'https://x/m' })
  })

  it('runs the MR pipeline when it has none', () => {
    expect(primaryAction(mrTask([]), cfg)).toEqual({ type: 'runMrPipeline', projectId: 2, iid: 1 })
  })

  it('offers nothing before the detail has loaded', () => {
    expect(primaryAction({ ...baseTask, detail: null }, cfg)).toBeNull()
  })
})

const detailOf = (task: PruebasTask): TaskDetail => {
  if (!task.detail) {
    throw new Error('task has no detail')
  }
  return task.detail
}

describe('hasHiddenFailure', () => {
  it('is true when a job outside the flow failed and false when only a flow job did', () => {
    expect(
      hasHiddenFailure(detailOf(mrTask([job('rspec', 'failed', 2), job('m-probar', 'success', 2)])))
    ).toBe(true)
    expect(hasHiddenFailure(detailOf(mrTask([job('m-probar', 'failed', 2)])))).toBe(false)
  })
})

describe('primaryAction when an MR detail failed to load', () => {
  it('never offers to run a pipeline for an MR whose state is unknown', () => {
    const detail = summarize(
      {
        epicIid: null,
        epic: null,
        mrs: [
          {
            projectId: 2,
            iid: 1,
            draft: false,
            mergeStatus: null,
            pipeline: null,
            jobs: [],
            error: 'HTTP 503'
          }
        ]
      },
      cfg
    )
    expect(primaryAction({ ...baseTask, kind: 'mr', epicIid: null, detail }, cfg)).toBeNull()
  })
})

describe('a task decided by its label', () => {
  const probarReady = [epicJob('probar', 'success'), epicJob('validar', 'manual')]
  const withLabel = (label: string | null, epicJobs: PruebasJob[] = probarReady): PruebasTask => ({
    ...epicTask(epicJobs, [job('m-deploy', 'success', 2)]),
    label
  })

  it('is "returned" with the returned label, whatever its old pipeline says', () => {
    expect(effectiveState(withLabel('to-fix'), cfg)).toBe('returned')
    expect(effectiveState(withLabel('reviewing'), cfg)).not.toBe('returned')
    expect(effectiveState({ ...withLabel('to-fix'), detail: null }, cfg)).toBeNull()
  })

  it('files returned and draft work under "waiting" and offers no action', () => {
    expect(sectionOf('returned')).toBe('waiting')
    expect(sectionOf('draft')).toBe('waiting')
    expect(primaryAction(withLabel('to-fix'), cfg)).toBeNull()
  })

  it('stays on the board as "mergeable" with the merge button when the round offers it', () => {
    const ready = withLabel('to-merge', [
      epicJob('probar', 'success'),
      epicJob('validar', 'success'),
      epicJob('mergear', 'manual')
    ])
    expect(effectiveState(ready, cfg)).toBe('mergeable')
    expect(primaryAction(ready, cfg)).toMatchObject({
      type: 'job',
      label: 'mergear',
      kind: 'play',
      confirm: 'merge'
    })
    expect(primaryAction(withLabel('to-merge'), cfg)).toBeNull()
  })

  it('is "in pruebas" with that label and offers nothing', () => {
    expect(effectiveState(withLabel('in-pruebas'), cfg)).toBe('in-pruebas')
    expect(primaryAction(withLabel('in-pruebas'), cfg)).toBeNull()
  })

  it('ignores the optional labels when the flow has none', () => {
    const bare: PruebasConfig = {
      ...cfg,
      labels: { ...cfg.labels, listaParaMergear: null, enPruebas: null }
    }
    expect(effectiveState(withLabel('to-merge'), bare)).toBe('validar-ready')
  })
})

describe('actionableJobs', () => {
  it('lists the flow jobs that have a button and leaves out the one the card button offers', () => {
    const task = epicTask([
      epicJob('probar', 'manual'),
      epicJob('validar', 'manual'),
      epicJob('devolver', 'manual')
    ])
    const jobs = task.detail?.epic?.jobs ?? []
    const all = actionableJobs(jobs, null)
    expect(all.length).toBeGreaterThan(1)
    expect(all.every((entry) => entry.flow && entry.action)).toBe(true)
    const offered = all[0].id
    const rest = actionableJobs(jobs, offered)
    expect(rest).toHaveLength(all.length - 1)
    expect(rest.map((entry) => entry.id)).not.toContain(offered)
  })
})
