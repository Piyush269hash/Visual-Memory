import test from 'node:test'
import assert from 'node:assert/strict'
import { parseFinalAnswer } from '../server/api.mjs'

test('returns only the structured final answer', () => {
  assert.equal(parseFinalAnswer('{"answer":"The result is 42. [1]"}'), 'The result is 42. [1]')
  assert.equal(parseFinalAnswer('<think>private</think>{"answer":"Final answer."}'), 'Final answer.')
  assert.equal(parseFinalAnswer('{"answer":"<think>private</think>Final answer."}'), 'Final answer.')
})

test('rejects missing, malformed and incomplete responses', () => {
  for (const value of ['', 'private reasoning', '{"thinking":"private"}', '{"answer":""}', '{"answer":"<think>unfinished"}']) {
    assert.throws(() => parseFinalAnswer(value))
  }
})
