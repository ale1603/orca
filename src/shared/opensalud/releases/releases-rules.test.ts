import { describe, expect, it } from 'vitest'
import {
  latestProductionTag,
  nextTag,
  productionOf,
  productionOfTag,
  publishableOf
} from './releases-rules'
import type { ManualJob, PendingCommit, TagInfo } from './releases-types'

const NOVEMBER = new Date('2026-11-27T10:00:00Z')
const PATTERN = /^\d{4}\.\d{2}\.\d+$/
const tag = (name: string): TagInfo => ({ name, sha: name, createdAt: '2026-11-01T00:00:00Z' })

describe('nextTag', () => {
  it('adds one to the highest patch of the month, numerically', () => {
    expect(nextTag(['2026.11.0', '2026.11.9', '2026.11.10', '2026.10.40'], NOVEMBER)).toBe(
      '2026.11.11'
    )
  })
  it('counts the -mx tags, as the CI job does', () => {
    expect(nextTag(['2026.11.2-mx'], NOVEMBER)).toBe('2026.11.3')
  })
  it('starts at zero in a new month', () => {
    expect(nextTag(['2026.10.7'], NOVEMBER)).toBe('2026.11.0')
    expect(nextTag([], new Date('2026-12-01T00:00:00Z'))).toBe('2026.12.0')
  })
})

describe('latestProductionTag', () => {
  it('picks the highest number, not the newest date', () => {
    const tags = ['2026.11.9', '2026.11.10', '2026.10.40'].map(tag)
    expect(latestProductionTag(tags, PATTERN)?.name).toBe('2026.11.10')
  })
  it('ignores -mx tags and names that do not fit the pattern', () => {
    const tags = ['2026.11.12-mx', 'rc-1', '2026.11.3'].map(tag)
    expect(latestProductionTag(tags, PATTERN)?.name).toBe('2026.11.3')
  })
  it('is null when nothing fits', () => {
    expect(latestProductionTag([], PATTERN)).toBeNull()
    expect(latestProductionTag([tag('rc-1')], PATTERN)).toBeNull()
  })
  it('finds the latest tag when the pattern is not the dotted default', () => {
    const tags = ['v12', 'v11', 'v10'].map((name, i) => ({
      ...tag(name),
      createdAt: `2026-11-0${3 - i}T00:00:00Z`
    }))
    expect(latestProductionTag(tags, /^v\d+$/)?.name).toBe('v12')
  })
  it('compares every run of digits in the name', () => {
    const tags = ['release-2026.11.9', 'release-2026.11.10'].map(tag)
    expect(latestProductionTag(tags, /^release-/)?.name).toBe('release-2026.11.10')
  })
  it('falls back to the date for names without any number', () => {
    const tags = [
      { name: 'alpha', sha: 'a', createdAt: '2026-11-01T00:00:00Z' },
      { name: 'beta', sha: 'b', createdAt: '2026-11-02T00:00:00Z' }
    ]
    expect(latestProductionTag(tags, /./)?.name).toBe('beta')
  })
})

const commit = (sha: string, title: string): PendingCommit => ({
  sha,
  title,
  createdAt: '2026-11-20T00:00:00Z'
})
const manual = (
  id: number,
  name: string,
  pipeline: { id: number; ref: string; sha: string }
): ManualJob => ({ id, name, createdAt: '2026-12-03T10:00:00.000Z', pipeline })
const dev = (id: number, sha: string): { id: number; ref: string; sha: string } => ({
  id,
  ref: 'development',
  sha
})
const CFG = { publishJob: 'publish', branch: 'development' }

describe('publishableOf', () => {
  // Newest merge first, as GitLab lists the commits of a range.
  const pending = [commit('c', 'C'), commit('b', 'B'), commit('a', 'A')]
  it('offers the pending commits whose branch pipeline still has the publish job, in branch order', () => {
    const jobs = [
      manual(9, 'publish', dev(30, 'a')),
      manual(8, 'other', dev(31, 'b')),
      manual(7, 'publish', dev(29, 'c'))
    ]
    expect(publishableOf(jobs, pending, CFG, 10)).toEqual([
      { pipelineId: 29, jobId: 7, sha: 'c', title: 'C' },
      { pipelineId: 30, jobId: 9, sha: 'a', title: 'A' }
    ])
  })
  it('ignores the publish job of other refs and of commits already tagged', () => {
    const jobs = [
      manual(9, 'publish', { id: 30, ref: 'hotfix/x', sha: 'a' }),
      manual(8, 'publish', dev(31, 'tagged'))
    ]
    expect(publishableOf(jobs, pending, CFG, 10)).toEqual([])
  })
  it('offers the older pipeline when the newer re-run lost the job', () => {
    // Pipeline 32 re-ran commit a without a manual publish job; pipeline 30 still has it.
    const jobs = [manual(10, 'other', dev(32, 'a')), manual(9, 'publish', dev(30, 'a'))]
    expect(publishableOf(jobs, pending, CFG, 10).map((item) => item.pipelineId)).toEqual([30])
  })
  it('offers one pipeline per commit, the newest that has the job', () => {
    const jobs = [manual(10, 'publish', dev(32, 'a')), manual(9, 'publish', dev(30, 'a'))]
    expect(publishableOf(jobs, pending, CFG, 10).map((item) => item.pipelineId)).toEqual([32])
  })
  it('respects the limit', () => {
    const jobs = [
      manual(9, 'publish', dev(30, 'a')),
      manual(8, 'publish', dev(31, 'b')),
      manual(7, 'publish', dev(29, 'c'))
    ]
    expect(publishableOf(jobs, pending, CFG, 2)).toHaveLength(2)
  })
  it('offers the latest branch pipelines when there is no tag to compare against', () => {
    const jobs = [manual(9, 'publish', dev(30, 'a')), manual(8, 'publish', dev(29, 'z'))]
    expect(publishableOf(jobs, null, CFG, 10).map((item) => item.sha)).toEqual(['a', 'z'])
  })
  it('is empty when nothing is pending', () => {
    expect(publishableOf([manual(9, 'publish', dev(30, 'a'))], [], CFG, 10)).toEqual([])
  })
})

describe('production', () => {
  const tagPipeline = { id: 40, ref: '2026.12.3', sha: 't' }
  it('keeps the ▶ of the tag pipeline, Mexico apart by the -mx suffix', () => {
    const jobs = [
      manual(5, 'prebuild-mx', tagPipeline),
      manual(4, 'deploy', tagPipeline),
      manual(3, 'deploy-mx', { id: 39, ref: '2026.12.2', sha: 'o' }),
      manual(2, 'publish', dev(38, 'd'))
    ]
    expect(productionOfTag(jobs, '2026.12.3')).toEqual({
      pipelineId: 40,
      es: [{ jobId: 4, name: 'deploy' }],
      mx: [{ jobId: 5, name: 'prebuild-mx' }]
    })
  })
  it('has no pipeline when nothing waits', () => {
    expect(productionOfTag([manual(2, 'publish', dev(38, 'd'))], '2026.12.3')).toEqual({
      pipelineId: null,
      es: [],
      mx: []
    })
    expect(productionOf([], 40)).toEqual({ pipelineId: null, es: [], mx: [] })
  })
  it('groups the jobs read again after a ▶', () => {
    expect(productionOf([{ id: 5, name: 'deploy-mx' }], 40)).toEqual({
      pipelineId: 40,
      es: [],
      mx: [{ jobId: 5, name: 'deploy-mx' }]
    })
  })
})
