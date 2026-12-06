// The sample responses of every route, checked against the shapes in shared/contracts (docs/adr/033 contract tests).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { note, noteList, problem } from '../../shared/contracts/api.ts'

test('a note has an id, a title and a creation time', () => {
  assert.ok(note.safeParse({ id: 1, title: 'milk', createdAt: '2026-12-06T12:00:00Z' }).success)
  assert.ok(!note.safeParse({ id: 0, title: 'milk', createdAt: '2026-12-06T12:00:00Z' }).success)
  assert.ok(!note.safeParse({ id: 1, title: '', createdAt: '2026-12-06T12:00:00Z' }).success)
})

test('the list is an array of notes', () => {
  assert.ok(noteList.safeParse([]).success)
  assert.ok(!noteList.safeParse({ id: 1 }).success)
})

test('an error is a status and a message', () => {
  assert.ok(problem.safeParse({ statusCode: 400, statusMessage: 'title must not be empty' }).success)
})
