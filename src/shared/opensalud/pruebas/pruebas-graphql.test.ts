import { describe, expect, it } from 'vitest'
import { GROUP_MRS_PAGE } from '../mrs/group-mrs.fixture'
import { parseGroupMrs } from '../mrs/group-mrs-parse'
import type { PruebasConfig } from '../opensalud-config'
import { epicPipelinesOf, issuesOf, mrDetailOf, rawMrOf } from './pruebas-graphql'

const cfg: PruebasConfig = {
  group: 'grp',
  epicsProjectId: 62,
  flowProjectIds: [11, 19],
  cycleLabels: ['pending check', 'checking', 'needs fixing'],
  labels: {
    pendiente: 'pending check',
    probando: 'checking',
    devuelta: 'needs fixing',
    listaParaMergear: 'ready to merge',
    enPruebas: null
  },
  targetBranch: 'development',
  pipelineRef: 'master',
  hotfixBranchPrefix: 'hotfix/',
  noDevLabel: 'sin-dev',
  qaLabelPrefix: 'QA: ',
  epicJobs: {
    probar: 'probar-tarea',
    validar: 'validar-tarea',
    devolver: 'devolver-tarea',
    mergear: 'mergear-tarea'
  },
  mrJobs: {
    probar: 'probar-tarea-en-desarrollo',
    deploy: ['desplegar-en-dev', 'desplegar-en-dev-mx'],
    validar: 'validar-tarea-para-mergear'
  }
}

const [withPipeline, , withoutPipeline] = parseGroupMrs(GROUP_MRS_PAGE.data).mrs

describe('rawMrOf and mrDetailOf', () => {
  it('gives Pruebas the MR as its rules already read it', () => {
    expect(rawMrOf(withPipeline)).toEqual({
      projectId: 11,
      iid: 1077,
      repo: 'launcher',
      title: 'MR 0 epics#300',
      description: 'Tarea: #40 (epic grp/epics#300). Closes #40',
      branch: 'features/40-x',
      labels: ['QA: tester'],
      draft: false,
      url: 'https://gitlab.example.com/grp/launcher/-/merge_requests/1077'
    })
  })

  it('builds the card detail with the pipeline, its url and jobs that carry allowFailure and a url', () => {
    const detail = mrDetailOf(withPipeline, 'gitlab.example.com')
    expect(detail.pipeline).toEqual({
      id: 29939,
      status: 'manual',
      url: 'https://gitlab.example.com/grp/launcher/-/pipelines/29939'
    })
    expect(detail.mergeStatus).toBe('unchecked')
    expect(
      detail.jobs.map((job) => [job.name, job.status, job.allowFailure, job.projectId])
    ).toEqual([
      ['validar-tarea-para-mergear', 'manual', false, 11],
      ['desplegar-en-dev', 'failed', false, 11],
      ['probar-tarea-en-desarrollo', 'success', true, 11]
    ])
    expect(detail.jobs[1].url).toBe('https://gitlab.example.com/grp/launcher/-/jobs/67078')
    expect(detail.jobs[1].reason).toBeNull()
  })

  it('leaves an MR without head pipeline with no pipeline and no jobs', () => {
    const detail = mrDetailOf(withoutPipeline, 'gitlab.example.com')
    expect(detail.pipeline).toBeNull()
    expect(detail.jobs).toEqual([])
    expect(detail.draft).toBe(false)
  })
})

describe('issuesOf', () => {
  const data = {
    group: {
      issues: {
        pageInfo: { hasNextPage: true },
        nodes: [
          {
            iid: '479',
            title: 'UI: frequency',
            webUrl: 'https://gitlab.example.com/grp/launcher/-/issues/479',
            projectId: 11,
            reference: 'grp/launcher#479',
            labels: {
              nodes: [{ title: 'enhancement', color: '#C8B8A9' }, { title: 'pending check' }]
            }
          },
          {
            iid: '388',
            title: 'Alcance por sucursal',
            webUrl: 'https://gitlab.example.com/grp/epics/-/issues/388',
            projectId: 62,
            reference: 'grp/epics#388',
            labels: { nodes: [{ title: 'pending check' }] }
          },
          {
            iid: '7',
            title: 'Outside the flow',
            webUrl: 'https://gitlab.example.com/grp/other/-/issues/7',
            projectId: 99,
            reference: 'grp/other#7',
            labels: { nodes: [{ title: 'checking' }] }
          },
          { title: 'no iid', projectId: 11 }
        ]
      }
    }
  }

  it('keeps epics and the local issues of the flow projects, with repo, labels and the page flag', () => {
    const { issues, truncated } = issuesOf(data, cfg)
    expect(issues).toEqual([
      {
        iid: 479,
        projectId: 11,
        repo: 'launcher',
        title: 'UI: frequency',
        url: 'https://gitlab.example.com/grp/launcher/-/issues/479',
        labels: ['enhancement', 'pending check'],
        isEpic: false
      },
      {
        iid: 388,
        projectId: 62,
        repo: 'epics',
        title: 'Alcance por sucursal',
        url: 'https://gitlab.example.com/grp/epics/-/issues/388',
        labels: ['pending check'],
        isEpic: true
      }
    ])
    expect(truncated).toBe(true)
  })

  it('reads nothing from an empty answer', () => {
    expect(issuesOf({}, cfg)).toEqual({ issues: [], truncated: false })
  })
})

describe('epicPipelinesOf', () => {
  const pipeline = (
    id: number,
    name: string,
    status: string,
    jobs: [number, string, string, boolean][]
  ) => ({
    id: `gid://gitlab/Ci::Pipeline/${id}`,
    name,
    status,
    createdAt: '2026-12-03T09:07:29Z',
    jobs: {
      nodes: jobs.map(([jobId, jobName, jobStatus, allowFailure]) => ({
        id: `gid://gitlab/Ci::Build/${jobId}`,
        name: jobName,
        status: jobStatus,
        allowFailure
      }))
    }
  })
  const data = {
    project: {
      pipelines: {
        nodes: [
          pipeline(29830, 'Epic #16', 'MANUAL', [
            [66715, 'mergear-tarea', 'SUCCESS', true],
            [66712, 'probar-tarea', 'MANUAL', false]
          ]),
          pipeline(29388, 'Epic #371', 'MANUAL', [[65353, 'probar-tarea', 'MANUAL', false]]),
          pipeline(29000, 'Epic #16', 'CANCELED', [[60000, 'probar-tarea', 'CANCELED', false]]),
          pipeline(28000, 'Sonda de epics', 'SUCCESS', []),
          {
            id: 'gid://gitlab/Ci::Pipeline/x',
            name: 'Epic #5',
            status: 'SUCCESS',
            jobs: { nodes: [] }
          }
        ]
      }
    }
  }

  it('keeps the newest round of each epic, lowercased, with job urls on the epics project', () => {
    const rounds = epicPipelinesOf(data, 'gitlab.example.com', 'grp/epics', 62)
    expect(
      Object.keys(rounds)
        .map(Number)
        .sort((a, b) => a - b)
    ).toEqual([16, 371])
    expect(rounds[16]).toEqual({
      id: 29830,
      status: 'manual',
      url: 'https://gitlab.example.com/grp/epics/-/pipelines/29830',
      jobs: [
        {
          id: 66715,
          name: 'mergear-tarea',
          stage: '',
          status: 'success',
          allowFailure: true,
          url: 'https://gitlab.example.com/grp/epics/-/jobs/66715',
          projectId: 62,
          reason: null
        },
        {
          id: 66712,
          name: 'probar-tarea',
          stage: '',
          status: 'manual',
          allowFailure: false,
          url: 'https://gitlab.example.com/grp/epics/-/jobs/66712',
          projectId: 62,
          reason: null
        }
      ]
    })
    expect(rounds[371]?.status).toBe('manual')
  })

  it('reads nothing from an empty answer', () => {
    expect(epicPipelinesOf({}, 'h', 'g/epics', 62)).toEqual({})
  })
})
