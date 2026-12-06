import { test } from 'node:test'
import assert from 'node:assert/strict'
import { InputError, id, text } from '../../server/utils/input.ts'

test('text trims and accepts a plain string', () => {
  assert.equal(text('  hello  ', 'title'), 'hello')
})

test('text refuses a non-string, an empty string and a string over the limit', () => {
  assert.throws(() => text(42, 'title'), InputError)
  assert.throws(() => text('   ', 'title'), /must not be empty/)
  assert.throws(() => text('x'.repeat(201), 'title'), /at most 200 characters/)
  assert.equal(text('x'.repeat(200), 'title'), 'x'.repeat(200))
})

test('id accepts a positive integer string and refuses everything else', () => {
  assert.equal(id('7'), 7)
  for (const bad of ['0', '-1', '1.5', 'abc', '', '99999999999999999999', undefined]) {
    assert.throws(() => id(bad), InputError, String(bad))
  }
})
