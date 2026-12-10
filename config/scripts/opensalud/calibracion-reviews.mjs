// Qué hizo el usuario con los borradores de Review IA: log <proyecto> <iid> <borrador> <fichero.json> | pending | ack <clave>...
// pending actualiza el estado, imprime lo descartado o editado aún sin comentar y sale 0 si hay algo (vale de --precheck de Orca), 1 si no.
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const HOST = 'gitlab.openhealth.es'
const DIR =
  process.env.CALIBRACION_DIR ?? 'C:/Users/aleja/.orca/bots/bot-calibracion-de-reviews/propuestas'
const LOG = join(DIR, 'propuestas.jsonl')
const STATE = join(DIR, 'estado.json')
const STALE_MS = 30 * 24 * 3600 * 1000 // shortcut: lo de hace más de 30 días ya no se consulta; subir si hay MRs que tardan más

function glab(path) {
  const out = execFileSync('glab', ['api', '--hostname', HOST, path], {
    encoding: 'utf8',
    maxBuffer: 50 * 1024 * 1024
  })
  return JSON.parse(out)
}

function glabAll(path) {
  const items = []
  for (let page = 1; ; page++) {
    const batch = glab(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`)
    items.push(...batch)
    if (batch.length < 100) {
      return items
    }
  }
}

// shortcut: un comentario propio en la misma línea cuenta como el borrador publicado; afinar si da falsos «aceptado»
export function classify(proposal, drafts, notes) {
  if (drafts.some((d) => String(d.id) === String(proposal.draft))) {
    return { status: 'pending' }
  }
  const sameSpot = (n) =>
    proposal.path
      ? n.position?.new_path === proposal.path && n.position?.new_line === proposal.line
      : n.body.startsWith(proposal.note.slice(0, 60))
  const published = notes.find((n) => sameSpot(n) && n.created_at >= proposal.at)
  if (!published) {
    return { status: 'discarded' }
  }
  return published.body.trim() === proposal.note.trim()
    ? { status: 'accepted' }
    : { status: 'edited', finalNote: published.body }
}

export function ownNotes(discussions, meId) {
  return discussions.flatMap((d) => d.notes).filter((n) => !n.system && n.author?.id === meId)
}

const keyOf = (p) => `${p.project}:${p.mr}:${p.draft}`
const readState = () => (existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {})
const readLog = () =>
  existsSync(LOG)
    ? readFileSync(LOG, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l))
    : []

function log(project, mr, draft, file) {
  const body = JSON.parse(readFileSync(file, 'utf8'))
  mkdirSync(DIR, { recursive: true })
  const record = {
    project: Number(project),
    mr: Number(mr),
    draft: Number(draft),
    note: body.note,
    path: body.position?.new_path ?? null,
    line: body.position?.new_line ?? null,
    at: new Date().toISOString()
  }
  appendFileSync(LOG, `${JSON.stringify(record)}\n`)
}

function pending() {
  const state = readState()
  const open = readLog().filter((p) => !state[keyOf(p)] && Date.now() - Date.parse(p.at) < STALE_MS)
  if (open.length) {
    const meId = glab('user').id
    const byMr = Object.groupBy(open, (p) => `${p.project}:${p.mr}`)
    for (const [mr, proposals] of Object.entries(byMr)) {
      const [project, iid] = mr.split(':')
      const base = `projects/${project}/merge_requests/${iid}`
      const drafts = glabAll(`${base}/draft_notes`)
      const notes = ownNotes(glabAll(`${base}/discussions`), meId)
      for (const p of proposals) {
        const result = classify(p, drafts, notes)
        if (result.status !== 'pending') {
          state[keyOf(p)] = { ...result, reported: result.status === 'accepted' }
        }
      }
    }
    mkdirSync(DIR, { recursive: true })
    writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`)
  }
  return readLog()
    .filter((p) => state[keyOf(p)] && !state[keyOf(p)].reported)
    .map((p) => ({ key: keyOf(p), ...p, outcome: state[keyOf(p)] }))
}

function ack(keys) {
  const state = readState()
  for (const key of keys) {
    if (!state[key]) {
      throw new Error(`Clave desconocida: ${key}`)
    }
    state[key].reported = true
  }
  writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`)
}

// El 1 queda para «nada pendiente»: un fallo (VPN, glab, módulo) sale con 3 y se distingue en el historial de Orca
process.on('uncaughtException', (error) => {
  console.error(error.message)
  process.exit(3)
})

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...args] = process.argv.slice(2)
  if (command === 'log' && args.length === 4 && args.slice(0, 3).every((a) => /^\d+$/.test(a))) {
    log(...args)
  } else if (command === 'pending') {
    const list = pending()
    if (list.length) {
      console.log(JSON.stringify(list, null, 2))
    }
    process.exit(list.length ? 0 : 1)
  } else if (command === 'ack' && args.length) {
    ack(args)
  } else {
    console.error(
      'Uso: calibracion-reviews.mjs log <proyecto> <iid> <borrador> <fichero.json> | pending | ack <clave>...'
    )
    process.exit(2)
  }
}
