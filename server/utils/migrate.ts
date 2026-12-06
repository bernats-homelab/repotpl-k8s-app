// Applies the migrations that are not recorded yet, one transaction, under an advisory lock so that several replicas
// starting together never apply the same one twice. The lock key is fixed for this app.
import type { Migration } from '../db/migrations'

export const MIGRATION_LOCK = 7316001

export interface Transactional {
  unsafe(sql: string, params?: unknown[]): Promise<unknown>
  <T = Record<string, unknown>[]>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T>
}

export async function migrate(
  sql: Transactional,
  list: readonly Migration[],
  log: (msg: string, attrs: Record<string, unknown>) => void = () => {},
): Promise<string[]> {
  const applied: string[] = []
  await sql.begin(async (tx: any) => {
    await tx`select pg_advisory_xact_lock(${MIGRATION_LOCK})`
    await tx`create table if not exists migration (id text primary key, applied_at timestamptz not null default now())`
    const done = new Set((await tx`select id from migration`).map((row: { id: string }) => row.id))
    for (const migration of list) {
      if (done.has(migration.id)) continue
      await tx.unsafe(migration.sql)
      await tx`insert into migration (id) values (${migration.id})`
      applied.push(migration.id)
      log('migration applied', { migration: migration.id })
    }
  })
  return applied
}
