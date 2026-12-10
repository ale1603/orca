import assert from 'node:assert/strict'
import { test } from 'node:test'
import { classify, ownNotes } from './calibracion-reviews.mjs'

const proposal = {
  draft: 4430,
  note: '🟡 **Menor** — texto original',
  path: 'a/B.cs',
  line: 12,
  at: '2026-12-09T10:00:00Z'
}
const published = (body, created_at = '2026-12-09T15:00:00Z', line = 12) => ({
  body,
  created_at,
  position: { new_path: 'a/B.cs', new_line: line }
})

test('sigue como borrador: pendiente', () => {
  assert.equal(classify(proposal, [{ id: 4430 }], []).status, 'pending')
})

test('publicado igual: aceptado; con otro texto: editado', () => {
  assert.equal(classify(proposal, [], [published(proposal.note)]).status, 'accepted')
  const edited = classify(proposal, [], [published('🟢 **Nit** — texto nuevo')])
  assert.equal(edited.status, 'edited')
  assert.equal(edited.finalNote, '🟢 **Nit** — texto nuevo')
})

test('sin borrador y sin nota publicada en ese punto: descartado', () => {
  assert.equal(classify(proposal, [], []).status, 'discarded')
  assert.equal(
    classify(proposal, [], [published(proposal.note, '2026-12-09T15:00:00Z', 99)]).status,
    'discarded'
  )
  assert.equal(
    classify(proposal, [], [published(proposal.note, '2026-12-08T15:00:00Z')]).status,
    'discarded'
  )
})

test('borrador general se empareja por el principio del texto', () => {
  const general = { ...proposal, path: null, line: null }
  assert.equal(
    classify(general, [], [{ body: general.note, created_at: '2026-12-09T15:00:00Z' }]).status,
    'accepted'
  )
})

test('ownNotes ignora notas de sistema y de otros', () => {
  const discussions = [
    {
      notes: [
        { system: true, author: { id: 1 } },
        { system: false, author: { id: 2 } },
        { system: false, author: { id: 1 }, body: 'x' }
      ]
    }
  ]
  assert.equal(ownNotes(discussions, 1).length, 1)
})
