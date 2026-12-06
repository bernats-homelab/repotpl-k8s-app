// Writes server/db/migrations.lock.json: the sha256 of each migration's SQL. Run it only when adding a migration (make
// migrations-lock): a published migration is never edited, and tests/architecture fails when one changes.
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { migrations } from '../server/db/migrations.ts'

const lock = Object.fromEntries(
  migrations.map((m) => [m.id, createHash('sha256').update(m.sql).digest('hex')]),
)
writeFileSync(join(import.meta.dirname, '..', 'server', 'db', 'migrations.lock.json'), `${JSON.stringify(lock, null, 2)}\n`)
console.log(`locked ${migrations.length} migration(s)`)
