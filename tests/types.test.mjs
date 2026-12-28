import test from 'node:test'
import assert from 'node:assert/strict'
import { newNote, matches, markdown } from '../src/types.ts'

test('new notes have unique IDs and are immediately due', () => {
  const a = newNote()
  const b = newNote()
  assert.notEqual(a.id, b.id)
  assert.ok(Date.parse(a.reviewAt) <= Date.now())
})

test('search matches tags and text without case sensitivity', () => {
  const note = { ...newNote(), title: 'Index Trees', insight: 'Balanced lookup', tags: ['Database'] }
  assert.ok(matches(note, ' database '))
  assert.ok(matches(note, 'LOOKUP'))
  assert.equal(matches(note, 'missing'), false)
})

test('Markdown includes image, context, source and tags', () => {
  const note = { ...newNote(), title: 'Trees\n101', insight: 'A concept', context: 'Example', source: 'Book', tags: ['data structures'] }
  const result = markdown(note, 'tree.png')
  for (const text of ['# Trees 101', '![](tree.png)', '## Context', '## Source', '#data-structures']) assert.ok(result.includes(text))
})
