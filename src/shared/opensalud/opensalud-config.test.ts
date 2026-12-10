import { describe, expect, it } from 'vitest'
import {
  applyConfigPatch,
  DEFAULT_REVIEW_CONFIG,
  EMPTY_OPENSALUD_CONFIG,
  effectiveEntornos,
  isConfigObjectText,
  parseEntornosConfig,
  parseOpenSaludConfig,
  parsePruebasConfig,
  parseReviewConfig
} from './opensalud-config'

const validPruebas = {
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
  mrJobs: { probar: 'm-probar', deploy: ['m-deploy', 'm-deploy-2'], validar: 'm-validar' }
}

describe('parseOpenSaludConfig', () => {
  it('reads a valid host and normalizes it', () => {
    expect(parseOpenSaludConfig('{"gitlabHost":"https://GitLab.Example.com/"}')).toEqual({
      gitlabHost: 'gitlab.example.com',
      pruebas: null,
      entornos: null,
      review: DEFAULT_REVIEW_CONFIG,
      releases: null
    })
  })

  it('means "not configured" for corrupt json, wrong types and invalid hosts', () => {
    for (const text of [
      '',
      'not json',
      'null',
      '[]',
      '{"gitlabHost":42}',
      '{"gitlabHost":"-X"}',
      '{}'
    ]) {
      expect(parseOpenSaludConfig(text)).toEqual(EMPTY_OPENSALUD_CONFIG)
    }
  })

  it('reads the pruebas block next to the host', () => {
    const config = parseOpenSaludConfig(
      JSON.stringify({ gitlabHost: 'gitlab.example.com', pruebas: validPruebas })
    )
    expect(config.gitlabHost).toBe('gitlab.example.com')
    expect(config.pruebas).toEqual(validPruebas)
  })
})

describe('parseReviewConfig', () => {
  it('falls back to the default when the block is missing or malformed', () => {
    expect(parseReviewConfig(undefined)).toEqual(DEFAULT_REVIEW_CONFIG)
    expect(parseReviewConfig({ default: '' })).toEqual(DEFAULT_REVIEW_CONFIG)
    expect(parseReviewConfig({ default: '/x {iid}', byProject: { a: 3 } })).toEqual(
      DEFAULT_REVIEW_CONFIG
    )
    expect(parseReviewConfig({ default: '/x {iid}', byProject: { a: '' } })).toEqual(
      DEFAULT_REVIEW_CONFIG
    )
  })
  it('accepts a template with or without per-project overrides', () => {
    expect(parseReviewConfig({ default: '/x {iid}' })).toEqual({
      default: '/x {iid}',
      byProject: {}
    })
    expect(parseReviewConfig({ default: '/x {iid}', byProject: { 'g/p': '/y {url}' } })).toEqual({
      default: '/x {iid}',
      byProject: { 'g/p': '/y {url}' }
    })
  })
  it('is part of the whole config, with the default when absent', () => {
    expect(parseOpenSaludConfig('{}').review).toEqual(DEFAULT_REVIEW_CONFIG)
    expect(parseOpenSaludConfig('{"review":{"default":"/z {iid}"}}').review.default).toBe(
      '/z {iid}'
    )
    expect(EMPTY_OPENSALUD_CONFIG.review).toEqual(DEFAULT_REVIEW_CONFIG)
  })
})

describe('parsePruebasConfig', () => {
  it('accepts a complete block', () => {
    expect(parsePruebasConfig(validPruebas)).toEqual(validPruebas)
  })

  it('returns null when a field is missing', () => {
    const { epicJobs, ...withoutEpicJobs } = validPruebas
    expect(epicJobs.mergear).toBe('e-mergear')
    expect(parsePruebasConfig(withoutEpicJobs)).toBeNull()
    expect(
      parsePruebasConfig({ ...validPruebas, epicJobs: { ...validPruebas.epicJobs, mergear: '' } })
    ).toBeNull()
  })

  it('returns null for project ids that are not positive integers', () => {
    expect(parsePruebasConfig({ ...validPruebas, flowProjectIds: [2, 'x'] })).toBeNull()
    expect(parsePruebasConfig({ ...validPruebas, flowProjectIds: [0] })).toBeNull()
    expect(parsePruebasConfig({ ...validPruebas, flowProjectIds: [] })).toBeNull()
    expect(parsePruebasConfig({ ...validPruebas, epicsProjectId: 1.5 })).toBeNull()
  })

  it('returns null for empty cycle labels or deploy jobs', () => {
    expect(parsePruebasConfig({ ...validPruebas, cycleLabels: [] })).toBeNull()
    expect(
      parsePruebasConfig({ ...validPruebas, mrJobs: { ...validPruebas.mrJobs, deploy: [] } })
    ).toBeNull()
  })

  it('returns null for non-objects', () => {
    for (const raw of [null, 'x', 3, [], undefined]) {
      expect(parsePruebasConfig(raw)).toBeNull()
    }
  })

  it('derives the labels from the cycle labels when the block is missing', () => {
    const { labels, ...withoutLabels } = validPruebas
    expect(labels.pendiente).toBe('to-review')
    expect(parsePruebasConfig(withoutLabels)?.labels).toEqual({
      pendiente: 'to-review',
      probando: 'reviewing',
      devuelta: 'to-fix',
      listaParaMergear: null,
      enPruebas: null
    })
    expect(parsePruebasConfig({ ...withoutLabels, cycleLabels: ['only'] })?.labels).toEqual({
      pendiente: 'only',
      probando: 'only',
      devuelta: 'only',
      listaParaMergear: null,
      enPruebas: null
    })
  })

  it('accepts a labels block without the optional stages and rejects a malformed one', () => {
    const minimal = { pendiente: 'a', probando: 'b', devuelta: 'c' }
    expect(parsePruebasConfig({ ...validPruebas, labels: minimal })?.labels).toEqual({
      ...minimal,
      listaParaMergear: null,
      enPruebas: null
    })
    expect(
      parsePruebasConfig({ ...validPruebas, labels: { ...minimal, enPruebas: null } })?.labels
        .enPruebas
    ).toBeNull()
    expect(parsePruebasConfig({ ...validPruebas, labels: { pendiente: 'a' } })).toBeNull()
    expect(parsePruebasConfig({ ...validPruebas, labels: { ...minimal, enPruebas: 3 } })).toBeNull()
    expect(parsePruebasConfig({ ...validPruebas, labels: 'x' })).toBeNull()
  })
})

describe('isConfigObjectText', () => {
  it('accepts an empty file and a JSON object, and rejects anything that would be overwritten blindly', () => {
    expect(isConfigObjectText('')).toBe(true)
    expect(isConfigObjectText('{}')).toBe(true)
    expect(isConfigObjectText('{"gitlabHost":"x"}')).toBe(true)
    for (const text of ['{"gitlabHost":"x",}', 'not json', '[]', 'null', '42']) {
      expect(isConfigObjectText(text)).toBe(false)
    }
  })
})

const validEntornos = {
  group: 'grp',
  epicsProjectId: null,
  defaultProjectIds: [1, 2],
  selectedProjectIds: null,
  staleDays: 30,
  healthPaths: { 'grp/api': '/health' },
  healthExpect: { 'grp/api': 'Healthy' },
  mirrors: { 'grp/web': { 'staging-b': 'staging' } }
}

describe('parseEntornosConfig', () => {
  it('accepts a complete block', () => {
    expect(parseEntornosConfig(validEntornos)).toEqual(validEntornos)
  })

  it('fills the optional parts with safe defaults', () => {
    expect(parseEntornosConfig({ group: 'grp', defaultProjectIds: [3] })).toEqual({
      group: 'grp',
      epicsProjectId: null,
      defaultProjectIds: [3],
      selectedProjectIds: null,
      staleDays: 45,
      healthPaths: {},
      healthExpect: {},
      mirrors: {}
    })
  })

  it('rejects a missing group, bad ids and wrongly typed maps', () => {
    expect(parseEntornosConfig({ ...validEntornos, group: '' })).toBeNull()
    expect(parseEntornosConfig({ ...validEntornos, defaultProjectIds: [0] })).toBeNull()
    expect(parseEntornosConfig({ ...validEntornos, selectedProjectIds: ['x'] })).toBeNull()
    expect(parseEntornosConfig({ ...validEntornos, staleDays: -1 })).toBeNull()
    expect(parseEntornosConfig({ ...validEntornos, healthPaths: { a: 1 } })).toBeNull()
    expect(parseEntornosConfig({ ...validEntornos, mirrors: { a: { b: 2 } } })).toBeNull()
    expect(parseEntornosConfig(null)).toBeNull()
  })

  it('is read next to the host and the testing flow', () => {
    const config = parseOpenSaludConfig(
      JSON.stringify({ gitlabHost: 'gitlab.example.com', entornos: validEntornos })
    )
    expect(config.entornos).toEqual(validEntornos)
    expect(config.pruebas).toBeNull()
  })
})

describe('applyConfigPatch', () => {
  it('changes only the patched keys and keeps everything else the user wrote', () => {
    const text = JSON.stringify({
      gitlabHost: 'a',
      extra: { keep: true },
      entornos: { group: 'g', unknownField: 1 }
    })
    const next = JSON.parse(applyConfigPatch(text, { gitlabHost: 'b' }))
    expect(next).toEqual({
      gitlabHost: 'b',
      extra: { keep: true },
      entornos: { group: 'g', unknownField: 1 }
    })
  })

  it('starts from an empty object for a missing or empty file', () => {
    expect(JSON.parse(applyConfigPatch('', { gitlabHost: 'x' }))).toEqual({ gitlabHost: 'x' })
  })

  it('refuses to patch a file that is not a JSON object', () => {
    for (const text of ['not json', '[]', 'null']) {
      expect(() => applyConfigPatch(text, { gitlabHost: 'x' })).toThrow()
    }
  })
})

describe('parseEntornosConfig hardening', () => {
  it('accepts only probe paths that stay on the environment host', () => {
    expect(parseEntornosConfig({ ...validEntornos, healthPaths: { a: '/health' } })).not.toBeNull()
    for (const bad of ['https://other.example.net/x', '//other.example.net/x', 'health', '']) {
      expect(parseEntornosConfig({ ...validEntornos, healthPaths: { a: bad } })).toBeNull()
    }
  })

  it('reads the optional epics project id', () => {
    expect(parseEntornosConfig({ ...validEntornos, epicsProjectId: 9 })?.epicsProjectId).toBe(9)
    expect(parseEntornosConfig(validEntornos)?.epicsProjectId).toBeNull()
    expect(parseEntornosConfig({ ...validEntornos, epicsProjectId: 0 })).toBeNull()
  })
})

describe('effectiveEntornos', () => {
  const pruebas = parsePruebasConfig(validPruebas)
  const own = parseEntornosConfig(validEntornos)
  const review = DEFAULT_REVIEW_CONFIG

  it('prefers the environments block when the user wrote one', () => {
    expect(
      effectiveEntornos({ gitlabHost: 'h', pruebas, entornos: own, review, releases: null })
    ).toEqual(own)
  })

  it('derives a working block from the testing flow when there is none', () => {
    expect(
      effectiveEntornos({ gitlabHost: 'h', pruebas, entornos: null, review, releases: null })
    ).toEqual({
      group: 'grp',
      epicsProjectId: 1,
      defaultProjectIds: [2, 3],
      selectedProjectIds: null,
      staleDays: 45,
      healthPaths: {},
      healthExpect: {},
      mirrors: {}
    })
  })

  it('has nothing to offer without either block', () => {
    expect(
      effectiveEntornos({ gitlabHost: 'h', pruebas: null, entornos: null, review, releases: null })
    ).toBeNull()
  })
})
