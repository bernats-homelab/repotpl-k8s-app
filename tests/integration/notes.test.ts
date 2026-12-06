// The API and the probes against a real Postgres, through the built server (make integration).
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import postgres from 'postgres'
import { migrations } from '../../server/db/migrations.ts'
import {
  closedPort,
  createDatabase,
  startServer,
  waitFor,
  type RunningServer,
  type TestDatabase,
} from './support/environment.ts'

const json = { 'content-type': 'application/json' }

describe('notes against a real Postgres', () => {
  let database: TestDatabase
  let server: RunningServer

  before(async () => {
    database = await createDatabase()
    server = await startServer({ databaseUrl: database.url })
  })

  after(async () => {
    await server?.stop()
    await database?.drop()
  })

  test('readiness is 200 with an empty body while the database answers', async () => {
    const response = await fetch(`${server.origin}/readyz`)
    assert.equal(response.status, 200)
    assert.equal(await response.text(), '')
  })

  test('a note is created, listed newest first, then deleted', async () => {
    const created = await fetch(`${server.origin}/api/notes`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ title: '  first  ' }),
    })
    assert.equal(created.status, 201)
    const first = await created.json()
    assert.equal(first.title, 'first')
    assert.equal(typeof first.id, 'number')
    assert.ok(!Number.isNaN(Date.parse(first.createdAt)), 'createdAt is an ISO date')

    const second = await (
      await fetch(`${server.origin}/api/notes`, { method: 'POST', headers: json, body: JSON.stringify({ title: 'second' }) })
    ).json()

    const listed = await (await fetch(`${server.origin}/api/notes`)).json()
    assert.deepEqual(
      listed.map((note: { id: number }) => note.id),
      [second.id, first.id],
    )

    const removed = await fetch(`${server.origin}/api/notes/${first.id}`, { method: 'DELETE' })
    assert.equal(removed.status, 204)
    const again = await fetch(`${server.origin}/api/notes/${first.id}`, { method: 'DELETE' })
    assert.equal(again.status, 404)

    const remaining = await (await fetch(`${server.origin}/api/notes`)).json()
    assert.deepEqual(
      remaining.map((note: { title: string }) => note.title),
      ['second'],
    )
  })

  test('an empty or too long title is refused with 400 and nothing is stored', async () => {
    for (const title of ['', '   ', 'x'.repeat(201)]) {
      const response = await fetch(`${server.origin}/api/notes`, {
        method: 'POST',
        headers: json,
        body: JSON.stringify({ title }),
      })
      assert.equal(response.status, 400, JSON.stringify(title.slice(0, 10)))
    }
    const listed = await (await fetch(`${server.origin}/api/notes`)).json()
    assert.equal(listed.length, 1)
  })

  test('a non-numeric id is refused with 400', async () => {
    const response = await fetch(`${server.origin}/api/notes/abc`, { method: 'DELETE' })
    assert.equal(response.status, 400)
  })
})

describe('start-up and failure modes', () => {
  test('two instances on one database apply the migrations once and both serve', async () => {
    const database = await createDatabase()
    const servers: RunningServer[] = []
    try {
      servers.push(await startServer({ databaseUrl: database.url }))
      servers.push(await startServer({ databaseUrl: database.url }))
      for (const instance of servers) {
        const response = await fetch(`${instance.origin}/api/notes`)
        assert.equal(response.status, 200)
      }
      const sql = postgres(database.url, { max: 1, onnotice: () => {} })
      try {
        const applied = await sql`select id from migration order by id`
        assert.deepEqual(
          applied.map((row) => row.id),
          migrations.map((migration) => migration.id),
        )
      } finally {
        await sql.end()
      }
    } finally {
      for (const instance of servers) await instance.stop()
      await database.drop()
    }
  })

  test('without DATABASE_URL the process starts, /healthz is 200 and the database routes say so', async () => {
    const server = await startServer()
    try {
      assert.equal((await fetch(`${server.origin}/healthz`)).status, 200)
      assert.equal((await fetch(`${server.origin}/readyz`)).status, 503)
      const response = await fetch(`${server.origin}/api/notes`)
      assert.equal(response.status, 503)
      const body = await response.json()
      assert.equal(body.data?.noDatabase, true)
    } finally {
      await server.stop()
    }
  })

  test('with a database that refuses connections, /readyz is 503 and /healthz still 200', async () => {
    const port = await closedPort()
    const server = await startServer({ databaseUrl: `postgres://app:app@127.0.0.1:${port}/app` })
    try {
      await waitFor(async () => (await fetch(`${server.origin}/readyz`)).status === 503, '/readyz to report 503')
      assert.equal((await fetch(`${server.origin}/healthz`)).status, 200)
      assert.equal((await fetch(`${server.origin}/api/notes`)).status, 503)
    } finally {
      await server.stop()
    }
  })
})
