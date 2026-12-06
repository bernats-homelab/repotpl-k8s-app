import { test } from 'node:test'
import assert from 'node:assert/strict'
import { migrations } from '../../server/db/migrations.ts'
import { MIGRATION_LOCK, migrate } from '../../server/utils/migrate.ts'

assert.equal(MIGRATION_LOCK, 7316001)

test('migration ids are unique and sorted', () => {
  const ids = migrations.map((m) => m.id)
  assert.equal(new Set(ids).size, ids.length)
  assert.deepEqual(ids, [...ids].sort())
  for (const id of ids) assert.match(id, /^[0-9]{3}_[a-z_]+$/)
})

// A transaction that records what it runs and answers the applied ids it is given.
function fakeSql(applied: string[]) {
  const statements: string[] = []
  const tx: any = Object.assign(
    async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const sql = strings.join('?')
      statements.push(sql)
      if (sql.includes('select id from migration')) return applied.map((id) => ({ id }))
      return []
    },
    {
      unsafe: async (sql: string) => {
        statements.push(`unsafe:${sql.trim().split('\n')[0]}`)
        return []
      },
    },
  )
  const sql: any = {
    begin: async (fn: (t: unknown) => Promise<unknown>) => fn(tx),
  }
  return { sql, statements }
}

test('migrate applies only the migrations not recorded yet, under the advisory lock', async () => {
  const { sql, statements } = fakeSql([])
  const applied = await migrate(sql, migrations)
  assert.deepEqual(applied, migrations.map((m) => m.id))
  assert.ok(statements[0].includes('pg_advisory_xact_lock'), 'the lock comes first')
})

test('migrate is a no-op when everything is recorded', async () => {
  const { sql, statements } = fakeSql(migrations.map((m) => m.id))
  assert.deepEqual(await migrate(sql, migrations), [])
  assert.ok(!statements.some((s) => s.startsWith('unsafe:')))
})
