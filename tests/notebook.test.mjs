import test from 'node:test'
import assert from 'node:assert/strict'
import { chunkPage, extractAnswer, makeNotebook, retrieve } from '../src/notebook.ts'

function source(id, text, enabled = true) {
  return { id, name: id, kind: 'Text', enabled, passages: chunkPage(text, id, 1) }
}

test('chunks retain source and page references', () => {
  const chunks = chunkPage('Learning concepts. '.repeat(250), 'doc', 4)
  assert.ok(chunks.length > 1)
  assert.ok(chunks.every(c => c.sourceId === 'doc' && c.page === 4 && c.text.length <= 1400))
  assert.equal(new Set(chunks.map(c => c.id)).size, chunks.length)
  assert.equal(chunkPage('  ', 'doc', 1).length, 0)
})

test('retrieval ranks matching sources and honors selection', () => {
  const sources = [source('trees', 'B trees support database indexing.'), source('bread', 'Bread uses yeast.'), source('hidden', 'Database indexing.', false)]
  const hits = retrieve(sources, 'How does database indexing work?')
  assert.equal(hits[0].sourceId, 'trees')
  assert.ok(hits.every(c => c.sourceId !== 'hidden'))
  assert.equal(retrieve(sources, 'unrelated zebra').length, 0)
})

test('summaries cover multiple selected sources and cite passages', () => {
  const hits = retrieve([source('one', 'First document.'), source('two', 'Second document.')], 'Summarize the main points')
  assert.equal(hits.length, 2)
  assert.match(extractAnswer(hits), /\[1\]/)
  assert.match(extractAnswer([]), /could not find/)
})

test('notebooks start empty with a trimmed title', () => {
  const book = makeNotebook('  Research  ')
  assert.equal(book.title, 'Research')
  assert.deepEqual(book.sources, [])
  assert.deepEqual(book.chat, [])
})
