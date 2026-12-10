// Cola de tareas de Todoist para el bot: peek | claim | finish <id> <fichero> | fail <id> <fichero>
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const API = 'https://api.todoist.com/api/v1'
const SECTIONS = { queue: 'Desarrollar', working: 'En curso', review: 'Revisar' }
const MAX_PER_RUN = 4 // la skill de orquestación recomienda unos 4 workers a la vez
const MAX_COMMENT_CHARS = 15000
const TASK_ID = /^[A-Za-z0-9_-]+$/

async function todoist(path, { method = 'GET', body } = {}) {
  const token = process.env.TODOIST_API_TOKEN
  if (!token) {
    throw new Error('Falta la variable de entorno TODOIST_API_TOKEN')
  }
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  })
  if (!response.ok) {
    throw new Error(`Todoist ${method} ${path.split('?')[0]}: ${response.status}`)
  }
  const text = await response.text()
  return text ? JSON.parse(text) : null
}

async function list(path) {
  const items = []
  let cursor
  do {
    const separator = path.includes('?') ? '&' : '?'
    const page = await todoist(
      cursor ? `${path}${separator}cursor=${encodeURIComponent(cursor)}` : path
    )
    items.push(...(page.results ?? page))
    cursor = page.next_cursor
  } while (cursor)
  return items
}

async function sectionIds() {
  const inbox = (await list('/projects')).find((project) => project.inbox_project)
  if (!inbox) {
    throw new Error('No encuentro la Bandeja de entrada')
  }
  const sections = await list(`/sections?project_id=${inbox.id}`)
  return Object.fromEntries(
    Object.entries(SECTIONS).map(([key, name]) => {
      const section = sections.find((candidate) => candidate.name === name)
      if (!section) {
        throw new Error(`Falta la sección «${name}» en la Bandeja de entrada`)
      }
      return [key, section.id]
    })
  )
}

// Las subtareas viajan con su tarea al moverla, así que no se reclaman por separado.
async function rootTasksIn(sectionId) {
  return (await list(`/tasks?section_id=${sectionId}`)).filter((task) => !task.parent_id)
}

function moveTo(taskId, sectionId) {
  return todoist(`/tasks/${taskId}/move`, { method: 'POST', body: { section_id: sectionId } })
}

async function peek() {
  const ids = await sectionIds()
  const queued = await rootTasksIn(ids.queue)
  console.log(`${SECTIONS.queue}: ${queued.length}`)
  return queued.length > 0 ? 0 : 1
}

// Reclama hasta MAX_PER_RUN tareas de la cola (el bot abre una sesión por cada una) y las pasa a «En curso».
// El resto sigue en «Desarrollar» y el precheck de la siguiente hora las recoge.
async function claim() {
  const ids = await sectionIds()
  const queued = await rootTasksIn(ids.queue)
  const claimed = queued.slice(0, MAX_PER_RUN)
  for (const task of claimed) {
    await moveTo(task.id, ids.working)
  }
  if (queued.length > claimed.length) {
    console.error(
      `Quedan ${queued.length - claimed.length} tareas en «${SECTIONS.queue}» para la próxima ejecución`
    )
  }
  console.log(
    JSON.stringify(
      claimed.map((task) => ({
        id: task.id,
        title: task.content,
        description: task.description,
        labels: task.labels
      }))
    )
  )
  return 0
}

async function close(taskId, summaryFile, prefix) {
  if (!TASK_ID.test(taskId ?? '')) {
    throw new Error('Id de tarea no válido')
  }
  const ids = await sectionIds()
  const task = await todoist(`/tasks/${taskId}`)
  if (task.section_id !== ids.working) {
    throw new Error(`La tarea no está en «${SECTIONS.working}»`)
  }
  const summary = readFileSync(summaryFile, 'utf8').trim() || '(sin resumen)'
  const content = `${prefix}${summary}`.slice(0, MAX_COMMENT_CHARS)
  await todoist('/comments', { method: 'POST', body: { task_id: taskId, content } })
  await moveTo(taskId, ids.review)
  return 0
}

const COMMANDS = {
  peek,
  claim,
  finish: (id, file) => close(id, file, ''),
  fail: (id, file) => close(id, file, '⚠ No terminada\n\n')
}

async function main(command, args) {
  const run = COMMANDS[command]
  if (!run) {
    console.error(
      'Uso: todoist-desarrollar.mjs peek | claim | finish <id> <fichero> | fail <id> <fichero>'
    )
    return 2
  }
  try {
    return await run(...args)
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    return 2
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...args] = process.argv.slice(2)
  process.exit(await main(command, args))
}
