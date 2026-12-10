import { describe, expect, it } from 'vitest'
import type { Json } from '../json-read'
import {
  assembleEnv,
  gidNumber,
  parseDeploymentRows,
  parseEnvNodes,
  type EnvNode
} from './entornos-parse'

const HOST = 'gitlab.example.com'
const DEPLOY_JOBS = ['desplegar-en-dev', 'desplegar-en-dev-mx']

// GraphQL `data` of project(fullPath: "grp/web").environments, as the instance answers it (tiers upper case, gids, paths).
const GRAPHQL = {
  project: {
    id: 'gid://gitlab/Project/19',
    environments: {
      nodes: [
        {
          name: 'production-mx',
          tier: 'PRODUCTION',
          externalUrl: 'https://app.example.mx',
          path: '/grp/web/-/environments/38',
          state: 'available',
          lastDeployment: {
            sha: 'c62534a8',
            ref: '2026.12.1',
            finishedAt: '2026-12-03T09:29:36Z',
            job: {
              name: 'deploy:mx',
              pipeline: {
                id: 'gid://gitlab/Ci::Pipeline/29832',
                path: '/grp/web/-/pipelines/29832'
              }
            },
            triggerer: { name: 'luis' }
          }
        },
        {
          name: 'production',
          tier: 'PRODUCTION',
          externalUrl: 'https://app.example.com',
          path: '/grp/web/-/environments/37',
          state: 'available',
          lastDeployment: {
            sha: '2072377d',
            ref: '2026.12.2',
            finishedAt: '2026-12-03T15:22:23Z',
            job: {
              name: 'deploy:prod',
              pipeline: {
                id: 'gid://gitlab/Ci::Pipeline/30021',
                path: '/grp/web/-/pipelines/30021'
              }
            },
            triggerer: { name: 'ana' }
          }
        },
        {
          name: 'staging-mx',
          tier: 'STAGING',
          externalUrl: null,
          path: '/grp/web/-/environments/36',
          state: 'available',
          lastDeployment: null
        },
        {
          name: 'staging',
          tier: 'STAGING',
          externalUrl: 'https://test.example.com',
          path: '/grp/web/-/environments/35',
          state: 'available',
          lastDeployment: {
            sha: '2072377d',
            ref: 'development',
            finishedAt: '2026-12-03T14:48:57Z',
            job: {
              name: 'deploy:test',
              pipeline: {
                id: 'gid://gitlab/Ci::Pipeline/30011',
                path: '/grp/web/-/pipelines/30011'
              }
            },
            triggerer: { name: 'ana' }
          }
        },
        {
          name: 'development',
          tier: 'DEVELOPMENT',
          externalUrl: 'https://dev.example.com',
          path: '/grp/web/-/environments/34',
          state: 'available',
          lastDeployment: {
            sha: 'd7e69877',
            ref: 'refs/merge-requests/257/head',
            finishedAt: '2026-12-03T15:10:32Z',
            job: {
              name: 'desplegar-en-dev',
              pipeline: {
                id: 'gid://gitlab/Ci::Pipeline/30014',
                path: '/grp/web/-/pipelines/30014'
              }
            },
            triggerer: { name: 'luis' }
          }
        }
      ]
    }
  }
}

// REST `projects/:id/deployments?order_by=updated_at&sort=desc`, newest first; `finished_at` lives on the deployable.
const row = (
  env: string,
  status: string,
  ref: string,
  job: string,
  updatedAt: string,
  finishedAt: string | null,
  pipeline: number
): Json => ({
  id: pipeline * 10,
  iid: pipeline,
  ref,
  sha: `sha-${pipeline}`,
  created_at: updatedAt,
  updated_at: updatedAt,
  user: { name: 'ana' },
  environment: { name: env },
  deployable: {
    name: job,
    status,
    finished_at: finishedAt,
    pipeline: { id: pipeline, web_url: `https://${HOST}/grp/web/-/pipelines/${pipeline}` }
  },
  status
})
const ROWS: Json[] = [
  row(
    'development',
    'skipped',
    'refs/merge-requests/1028/head',
    'desplegar-en-dev',
    '2026-12-03T19:19:54Z',
    null,
    30104
  ),
  row(
    'development',
    'created',
    'refs/merge-requests/998/head',
    'desplegar-en-dev',
    '2026-12-03T16:27:44Z',
    null,
    30064
  ),
  row(
    'staging-mx',
    'blocked',
    'development',
    'build-docker-test-mx',
    '2026-12-03T16:06:41Z',
    null,
    30076
  ),
  row(
    'staging',
    'success',
    'development',
    'deploy-docker-test',
    '2026-12-03T16:06:40Z',
    '2026-12-03T16:06:40Z',
    30076
  ),
  row(
    'development',
    'blocked',
    'development',
    'deploy-docker-dev-ec2',
    '2026-12-03T16:05:20Z',
    null,
    30076
  ),
  row(
    'development',
    'success',
    'development',
    'deploy-docker-dev-ec2',
    '2026-12-03T15:40:00Z',
    '2026-12-03T15:40:00Z',
    30040
  ),
  row(
    'production',
    'success',
    '2026.12.3',
    'deploy',
    '2026-12-03T15:20:55Z',
    '2026-12-03T15:20:55Z',
    30023
  ),
  row('production-mx', 'skipped', '2026.12.3', 'deploy-mx', '2026-12-03T15:19:57Z', null, 30023),
  row(
    'development',
    'success',
    'refs/merge-requests/257/head',
    'desplegar-en-dev',
    '2026-12-03T15:10:32Z',
    '2026-12-03T15:10:32Z',
    30014
  ),
  row(
    'staging',
    'failed',
    'development',
    'deploy-docker-test',
    '2026-12-03T14:00:00Z',
    '2026-12-03T14:00:00Z',
    30000
  )
]

const nodeNamed = (name: string): EnvNode => {
  const node = parseEnvNodes(GRAPHQL, HOST).find((candidate) => candidate.name === name)
  if (!node) {
    throw new Error(`no node ${name}`)
  }
  return node
}

describe('gidNumber', () => {
  it('reads the numeric id at the end of a GraphQL global id', () => {
    expect(gidNumber('gid://gitlab/Ci::Pipeline/30105')).toBe(30105)
    expect(gidNumber('')).toBeNull()
    expect(gidNumber(undefined)).toBeNull()
  })
})

describe('parseEnvNodes', () => {
  it('maps a node: tier in lower case, urls from paths and the host, last success with its job and pipeline', () => {
    const dev = nodeNamed('development')
    expect(dev).toEqual({
      name: 'development',
      tier: 'development',
      externalUrl: 'https://dev.example.com',
      webUrl: 'https://gitlab.example.com/grp/web/-/environments/34',
      deployment: {
        status: 'success',
        ref: 'refs/merge-requests/257/head',
        sha: 'd7e69877',
        deployedAt: '2026-12-03T15:10:32Z',
        user: 'luis',
        pipelineUrl: 'https://gitlab.example.com/grp/web/-/pipelines/30014'
      },
      job: 'desplegar-en-dev',
      pipelineId: 30014
    })
  })
  it('keeps an environment that was never deployed, with nothing in it', () => {
    expect(nodeNamed('staging-mx')).toMatchObject({
      tier: 'staging',
      externalUrl: null,
      deployment: null,
      job: null,
      pipelineId: null
    })
    expect(parseEnvNodes(GRAPHQL, HOST)).toHaveLength(5)
    expect(parseEnvNodes({}, HOST)).toEqual([])
  })
})

describe('parseDeploymentRows', () => {
  it('reads each row with its environment, job, pipeline and when the job really ended', () => {
    const [skipped, , , success] = parseDeploymentRows(ROWS)
    expect(skipped).toEqual({
      env: 'development',
      status: 'skipped',
      job: 'desplegar-en-dev',
      pipelineId: 30104,
      deployment: {
        status: 'skipped',
        ref: 'refs/merge-requests/1028/head',
        sha: 'sha-30104',
        deployedAt: '2026-12-03T19:19:54Z',
        user: 'ana',
        pipelineUrl: 'https://gitlab.example.com/grp/web/-/pipelines/30104'
      }
    })
    expect(success.deployment.deployedAt).toBe('2026-12-03T16:06:40Z')
  })
})

describe('assembleEnv', () => {
  const rows = parseDeploymentRows(ROWS)
  it('the holder is the newest success of a flow deploy job, not any job', () => {
    const { env, holder } = assembleEnv(nodeNamed('development'), rows, DEPLOY_JOBS)
    expect(holder).toEqual({
      ref: 'refs/merge-requests/257/head',
      sha: 'sha-30014',
      pipelineId: 30014
    })
    // what runs is the last success of any job; the newest attempt that says something is that success too
    expect(env.deployment?.ref).toBe('refs/merge-requests/257/head')
    expect(env.latest?.ref).toBe('development')
    expect(env.latest?.status).toBe('success')
    expect(env.pending?.status).toBe('skipped')
    expect(env.devSlot).toBeNull()
  })
  it('takes the holder from the last success when no recent row is a flow deploy job, and never outside development', () => {
    const noRecent = rows.filter((candidate) => candidate.job !== 'desplegar-en-dev')
    expect(assembleEnv(nodeNamed('development'), noRecent, DEPLOY_JOBS).holder).toEqual({
      ref: 'refs/merge-requests/257/head',
      sha: 'd7e69877',
      pipelineId: 30014
    })
    expect(assembleEnv(nodeNamed('development'), rows, []).holder).toBeNull()
    expect(assembleEnv(nodeNamed('production'), rows, DEPLOY_JOBS).holder).toBeNull()
  })
  it('falls back to the last success when nothing recent says anything', () => {
    const mx = assembleEnv(nodeNamed('production-mx'), rows, DEPLOY_JOBS).env
    expect(mx.latest).toEqual(mx.deployment)
    expect(mx.pending).toMatchObject({ status: 'skipped', ref: '2026.12.3' })
    const stagingMx = assembleEnv(nodeNamed('staging-mx'), rows, DEPLOY_JOBS).env
    expect(stagingMx.latest).toBeNull()
    expect(stagingMx.pending?.status).toBe('blocked')
    expect(assembleEnv(nodeNamed('production'), [], DEPLOY_JOBS).env.latest?.ref).toBe('2026.12.2')
  })
  it('the latest attempt is the newest success, failure or run, so an older failure does not show', () => {
    const staging = assembleEnv(nodeNamed('staging'), rows, DEPLOY_JOBS).env
    expect(staging.latest).toMatchObject({ status: 'success', deployedAt: '2026-12-03T16:06:40Z' })
    expect(staging.pending).toBeNull()
    expect(assembleEnv(nodeNamed('production'), rows, DEPLOY_JOBS).env.latest?.ref).toBe(
      '2026.12.3'
    )
  })
})
