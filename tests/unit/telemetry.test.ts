import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ehFalhaDeConexao, nomeDoSpan } from '../../server/utils/telemetry.ts'

test('a span is named after the verb and the table, never the values', () => {
  assert.equal(nomeDoSpan('select id, title from note order by id'), 'SELECT note')
  assert.equal(nomeDoSpan('\n  insert into note (title) values ($1)'), 'INSERT note')
  assert.equal(nomeDoSpan('delete from note where id = $1'), 'DELETE note')
  assert.equal(nomeDoSpan('select 1'), 'SQL')
})

test('a lost connection is found in the cause chain and in aggregate errors', () => {
  assert.equal(ehFalhaDeConexao({ code: 'ECONNREFUSED' }), true)
  assert.equal(ehFalhaDeConexao({ cause: { code: '57P01' } }), true)
  assert.equal(ehFalhaDeConexao({ errors: [{ code: 'ECONNRESET' }] }), true)
  assert.equal(ehFalhaDeConexao({ code: '23505' }), false, 'a constraint violation is the caller’s error')
  assert.equal(ehFalhaDeConexao(new Error('boom')), false)
  assert.equal(ehFalhaDeConexao(null), false)
})
