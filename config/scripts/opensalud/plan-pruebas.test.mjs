import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lastAssigned, pendingFrom } from './plan-pruebas.mjs'

const add = (created_at, name = 'QA: alejandro.perez') => ({
  action: 'add',
  created_at,
  label: { name }
})

test('lastAssigned toma la última vez que se añadió la etiqueta', () => {
  const events = [
    add('2026-12-01T10:00:00Z'),
    {
      action: 'remove',
      created_at: '2026-12-02T10:00:00Z',
      label: { name: 'QA: alejandro.perez' }
    },
    add('2026-12-03T10:00:00Z'),
    add('2026-12-09T10:00:00Z', 'QA: alejandro')
  ]
  assert.equal(lastAssigned(events), '2026-12-03T10:00:00Z')
  assert.equal(lastAssigned([]), null)
})

test('pendingFrom salta lo ya planificado y repite si se reasigna', () => {
  const issues = [
    { iid: 1, title: 'a', web_url: 'u1' },
    { iid: 2, title: 'b', web_url: 'u2' },
    { iid: 3, title: 'c', web_url: 'u3' }
  ]
  const assignedAt = { 1: 'T1', 2: 'T2-nuevo', 3: null }
  const ledger = { 1: 'T1', 2: 'T2-viejo' }
  assert.deepEqual(
    pendingFrom(issues, assignedAt, ledger).map((p) => p.iid),
    [2]
  )
})
