import { describe, expect, it } from 'vitest'
import {
  canCancelJob,
  canCancelPipeline,
  canPlayJob,
  canRetryJob,
  canRetryPipeline,
  cleanTrace,
  gateNamesOf,
  gateSteps,
  groupByStage,
  hasTrace,
  isWaiting,
  mrOfPipeline,
  toneOfJob,
  toneOfPipelineStatus
} from './pipelines-rules'
import { parseOpenSaludConfig } from '../opensalud-config'
import type { PipelineJob } from './pipelines-types'

const job = (id: number, stage: string, status = 'success'): PipelineJob => ({
  id,
  name: `j${id}`,
  stage,
  status,
  url: null,
  allowFailure: false
})

describe('groupByStage', () => {
  it('orders stages by their first job id, whatever order the API answers in', () => {
    const groups = groupByStage([
      job(30, 'deploy'),
      job(20, 'test'),
      job(10, 'build'),
      job(21, 'test')
    ])
    expect(groups.map((group) => group.stage)).toEqual(['build', 'test', 'deploy'])
    expect(groups[1].jobs.map((item) => item.id)).toEqual([20, 21])
  })
  it('is empty for a pipeline without jobs', () => {
    expect(groupByStage([])).toEqual([])
  })
})

describe('job and pipeline actions', () => {
  it('plays only manual jobs', () => {
    expect(canPlayJob('manual')).toBe(true)
    expect(canPlayJob('failed')).toBe(false)
  })
  it('retries finished jobs, not running or manual ones', () => {
    for (const status of ['failed', 'success', 'canceled']) {
      expect(canRetryJob(status)).toBe(true)
    }
    for (const status of ['running', 'manual', 'pending']) {
      expect(canRetryJob(status)).toBe(false)
    }
  })
  it('cancels jobs that are still moving', () => {
    for (const status of ['running', 'pending', 'scheduled']) {
      expect(canCancelJob(status)).toBe(true)
    }
    expect(canCancelJob('success')).toBe(false)
  })
  it('does not cancel a job that only waits for a needs', () => {
    expect(canCancelJob('created')).toBe(false)
    expect(isWaiting('created')).toBe(true)
    expect(isWaiting('pending')).toBe(false)
  })
  it('retries a failed or canceled pipeline and cancels an open one', () => {
    expect(canRetryPipeline('failed')).toBe(true)
    expect(canRetryPipeline('running')).toBe(false)
    expect(canCancelPipeline('running')).toBe(true)
    expect(canCancelPipeline('manual')).toBe(false)
  })
})

describe('toneOfPipelineStatus', () => {
  it('maps GitLab statuses to the shared tones', () => {
    expect(toneOfPipelineStatus('success')).toBe('success')
    expect(toneOfPipelineStatus('failed')).toBe('danger')
    expect(toneOfPipelineStatus('running')).toBe('progress')
    expect(toneOfPipelineStatus('manual')).toBe('attention')
    expect(toneOfPipelineStatus('canceled')).toBe('neutral')
    expect(toneOfPipelineStatus('something-new')).toBe('neutral')
  })
})

describe('cleanTrace', () => {
  it('strips ANSI colors and carriage returns', () => {
    expect(cleanTrace('\u001b[32;1mok\u001b[0;m\r\nnext')).toBe('ok\nnext')
  })
  it('drops GitLab section markers', () => {
    expect(cleanTrace('section_start:1700000000:step_script\r\u001b[0Khello')).toBe('hello')
  })
  it('keeps only the tail of a huge trace', () => {
    expect(cleanTrace(`${'a'.repeat(50)}END`, 10)).toBe('aaaaaaaEND')
  })
  it('is empty for an empty trace', () => {
    expect(cleanTrace('')).toBe('')
  })
})

describe('review findings', () => {
  it('keeps the stage order and only the newest attempt after a retry', () => {
    // A retry is a new job (higher id) with the same name and stage as the one it replaces.
    const groups = groupByStage([
      { ...job(14, 'build'), name: 'build' },
      { ...job(10, 'build', 'failed'), name: 'build' },
      job(11, 'test'),
      job(12, 'test'),
      job(13, 'deploy')
    ])
    expect(groups.map((group) => group.stage)).toEqual(['build', 'test', 'deploy'])
    expect(groups[0].jobs.map((item) => item.id)).toEqual([14])
  })
  it('keeps two jobs of one stage that have different names', () => {
    const groups = groupByStage([
      { ...job(1, 'test'), name: 'unit' },
      { ...job(2, 'test'), name: 'e2e' }
    ])
    expect(groups[0].jobs).toHaveLength(2)
  })
  it('retries a canceled pipeline and cancels preparing or waiting jobs', () => {
    expect(canRetryPipeline('canceled')).toBe(true)
    expect(canCancelJob('preparing')).toBe(true)
    expect(canCancelJob('waiting_for_resource')).toBe(true)
  })
  it('keeps only the last state of a progress line', () => {
    expect(cleanTrace('pull 10%\rpull 60%\rpull 100%\ndone')).toBe('pull 100%\ndone')
  })
  it('reads CRLF line ends as plain line ends', () => {
    expect(cleanTrace('a\r\nb\r\n')).toBe('a\nb\n')
  })
  it('cleans before cutting, so color codes do not eat the tail budget', () => {
    expect(cleanTrace(`${'\u001b[31m'.repeat(20)}END`, 3)).toBe('END')
  })
})

const gate = (name: string, status: string, allowFailure = false): PipelineJob => ({
  id: 1,
  name,
  stage: 's',
  status,
  url: null,
  allowFailure
})

describe('toneOfJob', () => {
  it('a tolerated failure is a warning, a blocking one is red', () => {
    expect(toneOfJob(gate('deploy', 'failed', true))).toBe('attention')
    expect(toneOfJob(gate('validar', 'failed'))).toBe('danger')
    expect(toneOfJob(gate('validar', 'manual'))).toBe('attention')
    expect(toneOfJob(gate('validar', 'success'))).toBe('success')
  })
})

describe('hasTrace', () => {
  it('only a job that ran has a log', () => {
    for (const status of ['success', 'failed', 'running', 'canceled']) {
      expect(hasTrace(status)).toBe(true)
    }
    for (const status of ['manual', 'created', 'skipped', 'pending', 'scheduled']) {
      expect(hasTrace(status)).toBe(false)
    }
  })
})

const FLOW = {
  group: 'g',
  epicsProjectId: 1,
  flowProjectIds: [10],
  cycleLabels: ['a'],
  targetBranch: 'development',
  pipelineRef: 'main',
  hotfixBranchPrefix: 'hotfix/',
  noDevLabel: 'x',
  qaLabelPrefix: 'QA: ',
  epicJobs: { probar: 'ep', validar: 'ev', devolver: 'ed', mergear: 'em' },
  mrJobs: { probar: 'probar', deploy: ['deploy', 'deploy-mx'], validar: 'validar' }
}

describe('gateNamesOf', () => {
  it('lists the MR gates in press order and then the publish job', () => {
    const config = parseOpenSaludConfig(
      JSON.stringify({ pruebas: FLOW, releases: { publishJob: 'publish' } })
    )
    expect(gateNamesOf(config)).toEqual(['probar', 'deploy', 'deploy-mx', 'validar', 'publish'])
  })
  it('is empty without the blocks that name the jobs', () => {
    expect(gateNamesOf(parseOpenSaludConfig('{}'))).toEqual([])
    expect(gateNamesOf(null)).toEqual([])
    expect(gateNamesOf(parseOpenSaludConfig(JSON.stringify({ pruebas: FLOW })))).toEqual([
      'probar',
      'deploy',
      'deploy-mx',
      'validar'
    ])
  })
})

describe('gateSteps', () => {
  const names = ['probar', 'deploy', 'validar', 'publish']
  it('keeps the gates the pipeline has, in gate order, with their tones', () => {
    const steps = gateSteps(
      [
        gate('validar', 'manual'),
        gate('test', 'success'),
        gate('probar', 'success'),
        gate('deploy', 'failed', true)
      ],
      names
    )
    expect(steps).toEqual([
      { name: 'probar', status: 'success', tone: 'success' },
      { name: 'deploy', status: 'failed', tone: 'attention' },
      { name: 'validar', status: 'manual', tone: 'attention' }
    ])
  })
  it('counts a retried gate by its newest attempt, the last one listed', () => {
    expect(gateSteps([gate('deploy', 'failed'), gate('deploy', 'success')], names)).toEqual([
      { name: 'deploy', status: 'success', tone: 'success' }
    ])
  })
  it('is empty for a pipeline without gates or without configuration', () => {
    expect(gateSteps([gate('test', 'success')], names)).toEqual([])
    expect(gateSteps([gate('validar', 'manual')], [])).toEqual([])
  })
})

describe('mrOfPipeline', () => {
  const mrs = [
    {
      projectId: 10,
      iid: 7,
      title: 'Seven',
      headPipeline: { id: 100, jobs: [gate('validar', 'manual')] }
    },
    { projectId: 20, iid: 7, title: 'Other project', headPipeline: null }
  ]
  it('names the MR of a merge-request ref and its jobs when this is the head pipeline', () => {
    expect(mrOfPipeline({ id: 100, ref: 'refs/merge-requests/7/head' }, 10, mrs)).toEqual({
      mr: { iid: 7, title: 'Seven' },
      knownJobs: [gate('validar', 'manual')]
    })
  })
  it('names the MR but not the jobs of an older pipeline of the same MR', () => {
    expect(mrOfPipeline({ id: 99, ref: 'refs/merge-requests/7/head' }, 10, mrs)).toEqual({
      mr: { iid: 7, title: 'Seven' },
      knownJobs: null
    })
  })
  it('leaves a pipeline whose MR is not in memory as it came', () => {
    expect(mrOfPipeline({ id: 1, ref: 'refs/merge-requests/8/head' }, 10, mrs)).toEqual({
      mr: null,
      knownJobs: null
    })
    expect(mrOfPipeline({ id: 1, ref: 'refs/merge-requests/7/head' }, 10, [])).toEqual({
      mr: null,
      knownJobs: null
    })
    expect(mrOfPipeline({ id: 1, ref: 'development' }, 10, mrs)).toEqual({
      mr: null,
      knownJobs: null
    })
  })
})
