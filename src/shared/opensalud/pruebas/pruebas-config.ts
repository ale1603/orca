// The `pruebas` block of opensalud.json: the company's testing flow (projects, labels, job names).

/** The labels of the testing cycle by meaning; the last two are null when the flow has no such stage. */
export type PruebasLabels = {
  pendiente: string
  probando: string
  devuelta: string
  listaParaMergear: string | null
  enPruebas: string | null
}

export type PruebasConfig = {
  group: string
  epicsProjectId: number
  flowProjectIds: number[]
  /** Kept for the label filter and as the source of `labels` when the user wrote no block. */
  cycleLabels: string[]
  labels: PruebasLabels
  targetBranch: string
  pipelineRef: string
  hotfixBranchPrefix: string
  noDevLabel: string
  qaLabelPrefix: string
  epicJobs: { probar: string; validar: string; devolver: string; mergear: string }
  mrJobs: { probar: string; deploy: string[]; validar: string }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''
const isPositiveInt = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0
const isTextList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.every(isText)

/** A text, null for "no such stage", or undefined for anything else (which makes the block invalid). */
const optionalText = (value: unknown): string | null | undefined =>
  value === undefined || value === null ? null : isText(value) ? value : undefined

/** The block as written or, without one, the old positional meaning of `cycleLabels`: first = pending, second = checking, last = returned. */
function parsePruebasLabels(raw: unknown, cycleLabels: string[]): PruebasLabels | null {
  if (raw === undefined) {
    const first = cycleLabels.at(0) ?? ''
    return {
      pendiente: first,
      probando: cycleLabels.at(1) ?? first,
      devuelta: cycleLabels.at(-1) ?? first,
      listaParaMergear: null,
      enPruebas: null
    }
  }
  if (!isRecord(raw) || !isText(raw.pendiente) || !isText(raw.probando) || !isText(raw.devuelta)) {
    return null
  }
  const listaParaMergear = optionalText(raw.listaParaMergear)
  const enPruebas = optionalText(raw.enPruebas)
  if (listaParaMergear === undefined || enPruebas === undefined) {
    return null
  }
  return {
    pendiente: raw.pendiente,
    probando: raw.probando,
    devuelta: raw.devuelta,
    listaParaMergear,
    enPruebas
  }
}

/** Null unless every field is present and well-formed, so a half-written block never half-works. */
export function parsePruebasConfig(raw: unknown): PruebasConfig | null {
  if (!isRecord(raw) || !isRecord(raw.epicJobs) || !isRecord(raw.mrJobs)) {
    return null
  }
  const { group, epicsProjectId, flowProjectIds, cycleLabels, targetBranch, pipelineRef } = raw
  const { hotfixBranchPrefix, noDevLabel, qaLabelPrefix } = raw
  const { probar, validar, devolver, mergear } = raw.epicJobs
  const mr = raw.mrJobs
  if (
    !isText(group) ||
    !isPositiveInt(epicsProjectId) ||
    !Array.isArray(flowProjectIds) ||
    flowProjectIds.length === 0 ||
    !flowProjectIds.every(isPositiveInt) ||
    !isTextList(cycleLabels) ||
    !isText(targetBranch) ||
    !isText(pipelineRef) ||
    !isText(hotfixBranchPrefix) ||
    !isText(noDevLabel) ||
    !isText(qaLabelPrefix) ||
    !isText(probar) ||
    !isText(validar) ||
    !isText(devolver) ||
    !isText(mergear) ||
    !isText(mr.probar) ||
    !isTextList(mr.deploy) ||
    !isText(mr.validar)
  ) {
    return null
  }
  const labels = parsePruebasLabels(raw.labels, cycleLabels)
  if (!labels) {
    return null
  }
  return {
    group,
    epicsProjectId,
    flowProjectIds,
    cycleLabels,
    labels,
    targetBranch,
    pipelineRef,
    hotfixBranchPrefix,
    noDevLabel,
    qaLabelPrefix,
    epicJobs: { probar, validar, devolver, mergear },
    mrJobs: { probar: mr.probar, deploy: mr.deploy, validar: mr.validar }
  }
}
