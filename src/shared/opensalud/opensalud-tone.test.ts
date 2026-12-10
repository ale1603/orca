import { describe, expect, it } from 'vitest'
import { toneOfCell, toneOfSection, toneOfState, toneOfTier } from './opensalud-tone'

describe('toneOfSection', () => {
  it('colors a card by what the person has to do about it', () => {
    expect(toneOfSection('action')).toBe('attention')
    expect(toneOfSection('running')).toBe('progress')
    expect(toneOfSection('error')).toBe('danger')
    expect(toneOfSection('loading')).toBe('neutral')
    expect(toneOfSection('mergeable')).toBe('success')
    expect(toneOfSection('waiting')).toBe('neutral')
    expect(toneOfSection('in-pruebas')).toBe('progress')
  })
})

describe('toneOfState', () => {
  it('follows the section of the state', () => {
    expect(toneOfState('probar-ready')).toBe('attention')
    expect(toneOfState('probando')).toBe('progress')
    expect(toneOfState('deploy-failed')).toBe('danger')
  })

  it('keeps neutral what nothing is moving: returned, draft, no MRs and no status', () => {
    expect(toneOfState('returned')).toBe('neutral')
    expect(toneOfState('draft')).toBe('neutral')
    expect(toneOfState('no-mrs')).toBe('neutral')
    expect(toneOfState('unknown')).toBe('neutral')
  })

  it('follows the new sections: mergeable is green, in pruebas moves, a draft waits', () => {
    expect(toneOfState('mergeable')).toBe('success')
    expect(toneOfState('in-pruebas')).toBe('progress')
    expect(toneOfState('waiting-draft')).toBe('neutral')
  })
})

describe('toneOfCell', () => {
  it('says healthy, waiting, moving, broken and empty apart', () => {
    expect(toneOfCell('ok')).toBe('success')
    expect(toneOfCell('free')).toBe('success')
    expect(toneOfCell('busy')).toBe('attention')
    expect(toneOfCell('awaiting')).toBe('attention')
    expect(toneOfCell('stale')).toBe('attention')
    expect(toneOfCell('running')).toBe('progress')
    expect(toneOfCell('failed')).toBe('danger')
    expect(toneOfCell('none')).toBe('neutral')
  })
})

describe('toneOfTier', () => {
  it('tells development, staging and production apart; anything else is neutral', () => {
    expect(toneOfTier('development')).toBe('progress')
    expect(toneOfTier('staging')).toBe('attention')
    expect(toneOfTier('production')).toBe('success')
    expect(toneOfTier('testing')).toBe('neutral')
    expect(toneOfTier('other')).toBe('neutral')
  })
})
