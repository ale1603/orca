import { describe, expect, it } from 'vitest'
import type { PruebasConfig } from '../opensalud-config'
import { decorateJob, orderJobs, traceReason } from './pruebas-jobs'
import { parseAct, parseEpicIid, parseTaskRef } from './pruebas-parse'
import {
  buildTasks,
  cycleLabel,
  epicRefs,
  isHotfix,
  mrIssueNumber,
  myTests,
  newlyPending,
  pendingKeys,
  qaLabelFor
} from './pruebas-rules'
import { epicState, isOpenPipeline, mrState, summarize, worstState } from './pruebas-state'
import type { PruebasJob, PruebasTask, RawIssue, RawMr } from './pruebas-types'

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

const job = (name: string, status: string): PruebasJob => ({
  id: 1,
  name,
  stage: 's',
  status,
  allowFailure: false,
  url: null,
  projectId: 1,
  reason: null
})

describe('epicRefs', () => {
  it('reads short refs and group URLs, sorted and without duplicates', () => {
    const text = 'Closes epics#12, grp/epics#7, epics#12 and https://x/grp/epics/-/issues/30'
    expect(epicRefs(text, cfg)).toEqual([7, 12, 30])
  })

  it('ignores URLs of another group and refs glued to a word', () => {
    expect(epicRefs('https://x/other/epics/-/issues/5 and myepics#9', cfg)).toEqual([])
  })
})

describe('mrIssueNumber', () => {
  it('lets the description win over the branch, which is only a hint', () => {
    expect(mrIssueNumber({ description: 'Closes #5', branch: 'features/9-x' })).toBe(5)
    expect(mrIssueNumber({ description: '', branch: 'fix/9-login' })).toBe(9)
    expect(mrIssueNumber({ description: '', branch: 'feature-x' })).toBeNull()
  })
})

describe('isHotfix and cycleLabel', () => {
  it('detects hotfixes by branch prefix or by the no-dev label', () => {
    expect(isHotfix({ branch: 'hotfix/x', labels: [] }, cfg)).toBe(true)
    expect(isHotfix({ branch: 'fix/1', labels: ['no-dev'] }, cfg)).toBe(true)
    expect(isHotfix({ branch: 'fix/1', labels: [] }, cfg)).toBe(false)
  })

  it('returns the first configured cycle label present', () => {
    expect(cycleLabel(['x', 'reviewing'], cfg)).toBe('reviewing')
    expect(cycleLabel(['x'], cfg)).toBeNull()
    expect(cycleLabel(['to-merge'], cfg)).toBe('to-merge')
    expect(cycleLabel(['in-pruebas', 'to-fix'], cfg)).toBe('to-fix')
  })
})

describe('buildTasks', () => {
  const issue = (over: Partial<RawIssue>): RawIssue => ({
    iid: 1,
    projectId: 2,
    repo: 'api',
    title: 'T',
    url: 'https://x/i',
    labels: ['reviewing'],
    isEpic: false,
    ...over
  })
  const mr = (over: Partial<RawMr>): RawMr => ({
    projectId: 2,
    iid: 1,
    repo: 'api',
    title: 'M',
    description: '',
    branch: 'b',
    labels: [],
    draft: false,
    url: 'https://x/m',
    ...over
  })

  const epic = issue({ iid: 10, projectId: 1, repo: 'epics', isEpic: true })
  const local5 = issue({ iid: 5 })
  const local6 = issue({ iid: 6, projectId: 3, repo: 'web' })
  const cited = mr({ projectId: 3, iid: 2, repo: 'web', title: 'B epics#10' })
  const ofLocal5 = mr({ projectId: 2, iid: 1, description: 'Closes #5' })
  const ofLocal6 = mr({
    projectId: 3,
    iid: 7,
    repo: 'web',
    title: 'epics#10 too',
    description: 'Closes #6'
  })
  const hotfix = mr({ projectId: 2, iid: 20, branch: 'hotfix/x' })
  const loose = mr({ projectId: 2, iid: 21, labels: ['reviewing'] })
  const ignored = mr({ projectId: 2, iid: 22 })

  const tasks = buildTasks(
    { issues: [local5, local6, epic], mrs: [cited, ofLocal5, ofLocal6, hotfix, loose, ignored] },
    cfg
  )

  it('orders epics, then issues, then loose MRs', () => {
    expect(tasks.map((t) => t.key)).toEqual(['epic:1#10', 'issue:2#5', 'mr:2!20', 'mr:2!21'])
  })

  it('gives an epic the MRs that cite it in title or description', () => {
    const epicTask = tasks[0]
    expect(epicTask.ref).toBe('#10')
    expect(epicTask.mrs.map((m) => `${m.projectId}!${m.iid}`)).toEqual(['3!2', '3!7'])
  })

  it('does not show an MR twice and drops an issue whose MRs all belong to an epic', () => {
    expect(tasks.some((t) => t.key === 'issue:3#6')).toBe(false)
    expect(tasks[1].ref).toBe('api#5')
    expect(tasks[1].mrs.map((m) => m.iid)).toEqual([1])
  })

  it('marks hotfixes, needs a cycle label for other loose MRs and ignores the rest', () => {
    expect(tasks[2].hotfix).toBe(true)
    expect(tasks[3].hotfix).toBe(false)
    expect(tasks.some((t) => t.key === 'mr:2!22')).toBe(false)
  })
})

describe('traceReason', () => {
  const esc = String.fromCharCode(27)
  it('keeps only stderr lines, without colors, and at most the last ones', () => {
    const text = [
      `2026-11-20T10:00:00.000Z 00E ${esc}[31mrefusing: dev busy by !5${esc}[0m`,
      '2026-11-20T10:00:01.000Z 00O normal output',
      'not a runner line'
    ].join('\n')
    expect(traceReason(text)).toEqual(['refusing: dev busy by !5'])
    const many = Array.from(
      { length: 20 },
      (_, i) => `2026-11-20T10:00:00.000Z 00E line ${i}`
    ).join('\n')
    const kept = traceReason(many)
    expect(kept).toHaveLength(15)
    expect(kept[14]).toBe('line 19')
  })
})

describe('decorateJob', () => {
  it('offers play on manual jobs and retry on failed or canceled ones', () => {
    expect(decorateJob(job('e-probar', 'manual'), {}, cfg).action).toBe('play')
    expect(decorateJob(job('e-probar', 'failed'), {}, cfg).action).toBe('retry')
    expect(decorateJob(job('e-probar', 'canceled'), {}, cfg).action).toBe('retry')
    expect(decorateJob(job('e-probar', 'success'), {}, cfg).action).toBeNull()
  })

  it('offers nothing inside a canceled pipeline', () => {
    expect(
      decorateJob(job('e-probar', 'manual'), { pipelineStatus: 'canceled' }, cfg).action
    ).toBeNull()
  })

  it('asks for confirmation on merge, return and validation without dev', () => {
    expect(decorateJob(job('e-mergear', 'manual'), {}, cfg).confirm).toBe('merge')
    expect(decorateJob(job('e-devolver', 'manual'), {}, cfg).confirm).toBe('return')
    expect(decorateJob(job('m-validar', 'manual'), { probarStatus: 'failed' }, cfg).confirm).toBe(
      'no-dev'
    )
    expect(
      decorateJob(job('m-validar', 'manual'), { probarStatus: 'success' }, cfg).confirm
    ).toBeNull()
    expect(decorateJob(job('e-mergear', 'success'), {}, cfg).confirm).toBeNull()
  })

  it('flags flow jobs apart from the rest', () => {
    expect(decorateJob(job('m-deploy-mx', 'success'), {}, cfg).flow).toBe(true)
    expect(decorateJob(job('rspec', 'success'), {}, cfg).flow).toBe(false)
  })
})

describe('orderJobs', () => {
  it('sorts by the given names and puts unknown ones last', () => {
    const sorted = orderJobs([job('z', 'x'), job('b', 'x'), job('a', 'x')], ['a', 'b'])
    expect(sorted.map((j) => j.name)).toEqual(['a', 'b', 'z'])
  })
})

describe('mrState', () => {
  const tolerated = (name: string): PruebasJob => ({ ...job(name, 'failed'), allowFailure: true })

  it.each([
    [[], 'no-pipeline'],
    [[job('m-validar', 'success')], 'merge-ready'],
    [[job('m-validar', 'failed')], 'validate-failed'],
    [[job('m-deploy', 'failed')], 'deploy-failed'],
    [[job('m-deploy', 'success')], 'in-dev'],
    [[job('m-probar', 'failed')], 'probar-failed'],
    [[job('m-probar', 'success'), job('m-deploy', 'running')], 'deploying'],
    [[job('m-probar', 'manual')], 'probar-ready'],
    [[job('m-probar', 'success'), job('m-deploy', 'skipped')], 'unknown']
  ])('%j -> %s', (jobs, expected) => {
    expect(mrState(jobs, cfg)).toBe(expected)
  })

  it('considers every deploy job: one failing or still running decides', () => {
    expect(mrState([job('m-deploy', 'success'), job('m-deploy-mx', 'failed')], cfg)).toBe(
      'deploy-failed'
    )
    expect(mrState([job('m-deploy', 'success'), job('m-deploy-mx', 'running')], cfg)).toBe(
      'deploying'
    )
    expect(mrState([job('m-deploy', 'success'), job('m-deploy-mx', 'success')], cfg)).toBe('in-dev')
  })

  it('probar failing wins over the deploys that depended on it', () => {
    expect(mrState([job('m-probar', 'failed'), job('m-deploy', 'failed')], cfg)).toBe(
      'probar-failed'
    )
  })

  it('a tolerated deploy failure (86) is not a failed state', () => {
    expect(mrState([job('m-probar', 'manual'), tolerated('m-deploy')], cfg)).toBe('probar-ready')
    expect(mrState([job('m-probar', 'success'), tolerated('m-deploy')], cfg)).toBe('unknown')
  })
})

describe('worstState', () => {
  it('picks the most backward MR and reports no MRs', () => {
    expect(worstState([])).toBe('no-mrs')
    expect(worstState(['in-dev', 'probar-ready'])).toBe('probar-ready')
    expect(worstState(['merge-ready', 'in-dev'])).toBe('in-dev')
  })
})

describe('epicState', () => {
  const e = (name: keyof PruebasConfig['epicJobs'], status: string): PruebasJob =>
    job(cfg.epicJobs[name], status)

  it('has no state without a pipeline or with a canceled one', () => {
    expect(epicState([], null, [], cfg)).toBe('no-pipeline')
    expect(epicState([e('probar', 'manual')], 'canceled', [], cfg)).toBe('canceled')
  })

  it('reports what happened before what can be pressed', () => {
    const failedValidar = [e('probar', 'success'), e('validar', 'failed'), e('mergear', 'manual')]
    expect(epicState(failedValidar, 'success', ['in-dev'], cfg)).toBe('validar-failed')
    expect(epicState([e('mergear', 'success')], 'success', [], cfg)).toBe('merged')
    expect(epicState([e('mergear', 'running')], 'running', [], cfg)).toBe('mergeando')
    expect(epicState([e('mergear', 'failed')], 'failed', [], cfg)).toBe('mergear-failed')
    expect(epicState([e('mergear', 'manual')], 'manual', [], cfg)).toBe('mergear-ready')
    expect(epicState([e('validar', 'running')], 'running', [], cfg)).toBe('validando')
  })

  it('walks probar: ready, failed, running and success', () => {
    expect(epicState([e('probar', 'manual')], 'manual', [], cfg)).toBe('probar-ready')
    expect(epicState([e('probar', 'failed')], 'failed', [], cfg)).toBe('probar-failed')
    expect(epicState([e('probar', 'running')], 'running', [], cfg)).toBe('probando')
    expect(epicState([e('probar', 'canceled')], 'running', [], cfg)).toBe('canceled')
  })

  it('after a good probar depends on how the MRs deployed', () => {
    const done = [e('probar', 'success'), e('validar', 'manual')]
    expect(epicState(done, 'manual', ['deploy-failed', 'in-dev'], cfg)).toBe('deploy-failed')
    expect(epicState(done, 'manual', ['deploying', 'in-dev'], cfg)).toBe('probando')
    expect(epicState(done, 'manual', ['in-dev', 'merge-ready'], cfg)).toBe('validar-ready')
  })

  it('waits for the developer while any MR of the task is a draft, whatever the round says', () => {
    const done = [e('probar', 'success'), e('validar', 'manual')]
    expect(epicState(done, 'manual', ['draft', 'in-dev'], cfg)).toBe('waiting-draft')
    expect(epicState([], null, ['draft'], cfg)).toBe('waiting-draft')
  })
})

describe('summarize', () => {
  it('is live only while some job advances by itself', () => {
    const idle = summarize(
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
            jobs: [job('m-probar', 'manual'), job('m-deploy', 'created')]
          }
        ]
      },
      cfg
    )
    expect(idle.live).toBe(false)
    expect(idle.epic).toBeNull()
    expect(idle.state).toBe('probar-ready')
    const running = summarize(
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
            jobs: [job('m-probar', 'running')]
          }
        ]
      },
      cfg
    )
    expect(running.live).toBe(true)
  })

  it('takes the epic state when there is an epic and orders its jobs', () => {
    const detail = summarize(
      {
        epicIid: 10,
        epic: {
          id: 5,
          status: 'manual',
          url: 'u',
          jobs: [job('e-mergear', 'created'), job('e-probar', 'manual')]
        },
        mrs: []
      },
      cfg
    )
    expect(detail.state).toBe('probar-ready')
    expect(detail.epic?.jobs.map((j) => j.name)).toEqual(['e-probar', 'e-mergear'])
    expect(detail.epic?.pipeline).toEqual({ id: 5, status: 'manual', url: 'u' })
  })
})

describe('isOpenPipeline', () => {
  it('counts rounds that are running, queued or waiting for a person', () => {
    expect(isOpenPipeline('manual')).toBe(true)
    expect(isOpenPipeline('running')).toBe(true)
    expect(isOpenPipeline('success')).toBe(false)
    expect(isOpenPipeline('canceled')).toBe(false)
  })
})

describe('input parsing', () => {
  it('parseAct keeps only valid actions, trims the reason and drops it on retry', () => {
    const base = { project: 3, jobId: '12', kind: 'play', motivo: ` ${'x'.repeat(600)} ` }
    expect(parseAct(base, cfg)).toEqual({
      project: 3,
      jobId: 12,
      kind: 'play',
      motivo: 'x'.repeat(500)
    })
    expect(parseAct({ ...base, kind: 'retry' }, cfg).motivo).toBe('')
    expect(parseAct({ ...base, project: 1 }, cfg).project).toBe(1)
  })

  it('parseAct rejects projects outside the flow, bad ids and unknown kinds', () => {
    expect(() => parseAct({ project: 99, jobId: 1, kind: 'play' }, cfg)).toThrow()
    expect(() => parseAct({ project: 2, jobId: 'abc', kind: 'play' }, cfg)).toThrow()
    expect(() => parseAct({ project: 2, jobId: 0, kind: 'play' }, cfg)).toThrow()
    expect(() => parseAct({ project: 2, jobId: 1, kind: 'delete' }, cfg)).toThrow()
    expect(() => parseAct(undefined, cfg)).toThrow()
  })

  it('parseEpicIid accepts positive integers only', () => {
    expect(parseEpicIid('12')).toBe(12)
    for (const bad of ['0', '1a', '-1', '', 1.5]) {
      expect(() => parseEpicIid(bad)).toThrow()
    }
  })

  it('parseTaskRef validates the epic and every MR against the configured projects', () => {
    expect(parseTaskRef({ epicIid: 5, mrs: [{ projectId: 2, iid: 3 }] }, cfg)).toEqual({
      epicIid: 5,
      mrs: [{ projectId: 2, iid: 3 }]
    })
    expect(parseTaskRef({ epicIid: null, mrs: [] }, cfg).epicIid).toBeNull()
    expect(() => parseTaskRef({ epicIid: 5, mrs: [{ projectId: 99, iid: 3 }] }, cfg)).toThrow()
    expect(() => parseTaskRef({ epicIid: 5, mrs: 'x' }, cfg)).toThrow()
    expect(() =>
      parseTaskRef(
        { epicIid: 5, mrs: Array.from({ length: 31 }, () => ({ projectId: 2, iid: 1 })) },
        cfg
      )
    ).toThrow()
  })
})

describe('summarize with an MR whose detail failed to load', () => {
  it('reports the MR as unknown instead of pretending it has no pipeline', () => {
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
    expect(detail.mrs[0].state).toBe('unknown')
    expect(detail.state).toBe('unknown')
  })
})

describe('summarize with a Draft MR', () => {
  it('says the MR is a draft instead of ready to test', () => {
    const detail = summarize(
      {
        epicIid: null,
        epic: null,
        mrs: [
          {
            projectId: 2,
            iid: 1,
            draft: true,
            mergeStatus: null,
            pipeline: null,
            jobs: [job('m-probar', 'manual')]
          }
        ]
      },
      cfg
    )
    expect(detail.mrs[0].state).toBe('draft')
    expect(detail.state).toBe('draft')
  })
})

describe('buildTasks with child tasks', () => {
  const epicIssue: RawIssue = {
    iid: 7,
    projectId: 1,
    repo: 'epics',
    title: 'Epic',
    url: 'https://x/grp/epics/-/issues/7',
    labels: ['reviewing'],
    isEpic: true
  }
  const childMr = (over: Partial<RawMr>): RawMr => ({
    projectId: 2,
    iid: 5,
    repo: 'api',
    title: 'Fix',
    description: 'Closes #11',
    branch: 'features/11-fix',
    labels: [],
    draft: false,
    url: 'https://x/grp/api/-/merge_requests/5',
    ...over
  })
  const children = { 7: [{ projectPath: 'grp/api', iid: 11 }] }

  it('hangs on the epic an MR that only closes one of its child tasks', () => {
    const tasks = buildTasks({ issues: [epicIssue], mrs: [childMr({})], children }, cfg)
    expect(tasks).toHaveLength(1)
    expect(tasks[0].mrs.map((mr) => mr.iid)).toEqual([5])
  })

  it('does not take an MR of another project with the same issue number', () => {
    const other = childMr({ projectId: 3, url: 'https://x/grp/web/-/merge_requests/5' })
    const tasks = buildTasks({ issues: [epicIssue], mrs: [other], children }, cfg)
    expect(tasks[0].mrs).toEqual([])
  })

  it('counts an MR once when it cites the epic and closes a child', () => {
    const both = childMr({ description: 'Closes #11 epics#7' })
    const tasks = buildTasks({ issues: [epicIssue], mrs: [both], children }, cfg)
    expect(tasks[0].mrs).toHaveLength(1)
  })

  it('works without children', () => {
    expect(buildTasks({ issues: [epicIssue], mrs: [] }, cfg)[0].mrs).toEqual([])
  })
})

describe('buildTasks with sibling MRs', () => {
  const loose = (
    projectId: number,
    iid: number,
    repo: string,
    over: Partial<RawMr> = {}
  ): RawMr => ({
    projectId,
    iid,
    repo,
    title: `T${iid}`,
    description: '',
    branch: 'b',
    labels: ['reviewing'],
    draft: false,
    url: `https://x/grp/${repo}/-/merge_requests/${iid}`,
    ...over
  })

  it('turns loose MRs that cite each other into one card keyed by the smallest MR', () => {
    const tasks = buildTasks(
      { issues: [], mrs: [loose(3, 2, 'web', { description: 'api!1' }), loose(2, 1, 'api')] },
      cfg
    )
    expect(tasks).toHaveLength(1)
    expect(tasks[0]).toMatchObject({ key: 'group:2!1', kind: 'mr', ref: 'api!1' })
    expect(tasks[0].mrs.map((mr) => mr.iid).sort()).toEqual([1, 2])
  })

  it('keeps a lone loose MR as before', () => {
    const [task] = buildTasks({ issues: [], mrs: [loose(2, 1, 'api')] }, cfg)
    expect(task).toMatchObject({ key: 'mr:2!1', label: 'reviewing', hotfix: false })
  })
})

describe('my tests and the pending notice', () => {
  const task = (key: string, labels: string[]): PruebasTask => ({
    key,
    kind: 'epic',
    ref: '#1',
    title: 't',
    url: 'u',
    label: labels.find((label) => label === 'to-review') ?? null,
    labels,
    hotfix: false,
    epicIid: 1,
    mrs: [],
    detail: null
  })

  it('builds the QA label from the prefix and the username', () => {
    expect(qaLabelFor('alejandro.perez', 'QA: ')).toBe('QA: alejandro.perez')
  })

  it('keeps only the tasks that carry my QA label, not a similar one', () => {
    const tasks = [task('a', ['QA: alejandro.perez']), task('b', ['QA: alejandro']), task('c', [])]
    expect(myTests(tasks, 'alejandro.perez', 'QA: ').map((item) => item.key)).toEqual(['a'])
  })

  it('lists the tasks waiting to be tested and tells which are new', () => {
    const tasks = [task('a', ['to-review']), task('b', ['reviewing']), task('c', ['to-review'])]
    expect(pendingKeys(tasks, cfg)).toEqual(['a', 'c'])
    expect(newlyPending(['a'], ['a', 'c'])).toEqual(['c'])
    expect(newlyPending(['a', 'c'], ['a'])).toEqual([])
  })
})
