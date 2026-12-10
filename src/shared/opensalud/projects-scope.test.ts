import { describe, expect, it } from 'vitest'
import { EMPTY_OPENSALUD_CONFIG, type OpenSaludConfig } from './opensalud-config'
import { scopedProjectIds } from './projects-scope'

const withEntornos = (selected: number[] | null): OpenSaludConfig => ({
  ...EMPTY_OPENSALUD_CONFIG,
  entornos: {
    group: 'g',
    epicsProjectId: null,
    defaultProjectIds: [1, 2],
    selectedProjectIds: selected,
    staleDays: 45,
    healthPaths: {},
    healthExpect: {},
    mirrors: {}
  }
})

describe('scopedProjectIds', () => {
  it('uses the user pick when there is one', () => {
    expect(scopedProjectIds(withEntornos([7]))).toEqual([7])
  })
  it('falls back to the defaults', () => {
    expect(scopedProjectIds(withEntornos(null))).toEqual([1, 2])
  })
  it('is empty when nothing is configured', () => {
    expect(scopedProjectIds(EMPTY_OPENSALUD_CONFIG)).toEqual([])
  })
})

describe('an empty pick', () => {
  it('means no projects, not the defaults', () => {
    expect(scopedProjectIds(withEntornos([]))).toEqual([])
  })
})
