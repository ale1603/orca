// Tareas con «QA: alejandro.perez» sin plan de pruebas: pending | done <iid>
// pending imprime JSON y sale 0 si hay alguna (vale de --precheck de Orca), 1 si no.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const HOST = 'gitlab.openhealth.es'
const EPICS_PROJECT_ID = 62
const QA_LABEL = 'QA: alejandro.perez'
const PLANS_DIR = process.env.PLANES_DIR ?? 'C:/Users/aleja/.orca/bots/bot-plan-de-pruebas/planes'
const LEDGER = join(PLANS_DIR, '.ledger.json')

function glab(path) {
  const out = execFileSync('glab', ['api', '--hostname', HOST, path], {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024
  })
  return JSON.parse(out)
}

// Momento en que se añadió la etiqueta por última vez: si se quita y se vuelve a poner, hay plan nuevo.
export function lastAssigned(events) {
  const adds = events.filter((e) => e.action === 'add' && e.label?.name === QA_LABEL)
  return adds.length
    ? adds
        .map((e) => e.created_at)
        .sort()
        .at(-1)
    : null
}

export function pendingFrom(issues, assignedAt, ledger) {
  return issues
    .filter((i) => assignedAt[i.iid] && ledger[i.iid] !== assignedAt[i.iid])
    .map((i) => ({ iid: i.iid, title: i.title, url: i.web_url, assignedAt: assignedAt[i.iid] }))
}

function readLedger() {
  return existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, 'utf8')) : {}
}

function pending() {
  const issues = glab(
    `projects/${EPICS_PROJECT_ID}/issues?labels=${encodeURIComponent(QA_LABEL)}&state=opened&per_page=100`
  )
  const assignedAt = {}
  for (const i of issues) {
    assignedAt[i.iid] = lastAssigned(
      glab(`projects/${EPICS_PROJECT_ID}/issues/${i.iid}/resource_label_events?per_page=100`)
    )
  }
  return pendingFrom(issues, assignedAt, readLedger())
}

function done(iid) {
  const issues = glab(
    `projects/${EPICS_PROJECT_ID}/issues/${iid}/resource_label_events?per_page=100`
  )
  const assigned = lastAssigned(issues)
  if (!assigned) {
    throw new Error(`La tarea ${iid} no tiene la etiqueta «${QA_LABEL}»`)
  }
  mkdirSync(PLANS_DIR, { recursive: true })
  writeFileSync(LEDGER, `${JSON.stringify({ ...readLedger(), [iid]: assigned }, null, 2)}\n`)
}

// El 1 queda para «nada pendiente»: un fallo (VPN, glab, módulo) sale con 3 y se distingue en el historial de Orca
process.on('uncaughtException', (error) => {
  console.error(error.message)
  process.exit(3)
})

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, arg] = process.argv.slice(2)
  if (command === 'pending') {
    const list = pending()
    if (list.length) {
      console.log(JSON.stringify(list, null, 2))
    }
    process.exit(list.length ? 0 : 1)
  } else if (command === 'done' && /^\d+$/.test(arg ?? '')) {
    done(arg)
  } else {
    console.error('Uso: plan-pruebas.mjs pending | done <iid>')
    process.exit(2)
  }
}
