// Rules of the code's shape, checked on the files (no imports run). A failure names the rule and the file.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { migrations } from '../../server/db/migrations.ts'

const root = join(import.meta.dirname, '..', '..')

function files(dir: string, pattern = /\.(ts|vue|mjs)$/): string[] {
  const out: string[] = []
  for (const name of readdirSync(join(root, dir))) {
    const path = join(root, dir, name)
    if (statSync(path).isDirectory()) out.push(...files(join(dir, name), pattern))
    else if (pattern.test(name)) out.push(relative(root, path))
  }
  return out
}

const read = (file: string) => readFileSync(join(root, file), 'utf8')

test('the client never imports the server, and the server never imports the client', () => {
  for (const file of files('app')) assert.doesNotMatch(read(file), /from ['"][./]*(server|tests)\//, file)
  for (const file of files('server')) assert.doesNotMatch(read(file), /from ['"][./]*app\//, file)
})

test('shared code imports neither the client nor the server', () => {
  for (const file of files('shared')) assert.doesNotMatch(read(file), /from ['"][./]*(app|server)\//, file)
})

test('only the database module talks to postgres', () => {
  for (const file of files('server')) {
    if (file === 'server/utils/db.ts') continue
    assert.doesNotMatch(read(file), /from ['"]postgres['"]/, file)
  }
})

test('configuration is read from the environment only where it is declared', () => {
  const allowed = new Set(['server/utils/db.ts', 'server/plugins/database.ts'])
  for (const file of files('server')) {
    if (!allowed.has(file)) assert.doesNotMatch(read(file), /process\.env/, file)
  }
})

test('the server logs through log(), never console', () => {
  for (const file of files('server')) {
    if (file === 'server/utils/log.ts') continue
    assert.doesNotMatch(read(file), /console\./, file)
  }
})

test('every API route parses its input through the shared helpers', () => {
  for (const file of files('server/api')) {
    const source = read(file)
    if (/\.get\.ts$/.test(file) && !/\.post|\[id\]/.test(file)) continue
    assert.match(source, /InputError|readBody|getRouterParam|database\(\)/, file)
  }
})

test('the migrations are the ones locked (a published migration is never edited)', () => {
  const lock = JSON.parse(read('server/db/migrations.lock.json')) as Record<string, string>
  for (const migration of migrations) {
    const hash = createHash('sha256').update(migration.sql).digest('hex')
    assert.equal(lock[migration.id], hash, `${migration.id}: run make migrations-lock only when adding a migration`)
  }
  assert.deepEqual(Object.keys(lock).sort(), migrations.map((m) => m.id).sort(), 'no migration removed from the list')
})

test('the deployment stays inside the platform contract (docs/adr/033)', () => {
  const deployment = read('deploy/base/deployment.yaml')
  assert.match(deployment, /image: app-image/)
  assert.match(deployment, /name: app-template-postgres-app/)
  assert.match(deployment, /path: \/readyz/)
  assert.doesNotMatch(read('deploy/base/kustomization.yaml'), /^images:/m)
  assert.doesNotMatch(read('deploy/base/kustomization.yaml'), /^namespace:/m)
})
