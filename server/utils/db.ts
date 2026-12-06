// The one Postgres of the app. The connection is read from DATABASE_URL (the Secret the platform gives, docs/adr/033)
// when first needed, so a process without one still starts and answers /healthz. Columns are snake_case in the database
// and camelCase in the code.
import postgres from 'postgres'
import { migrate } from './migrate'
import { migrations } from '../db/migrations'

type Sql = ReturnType<typeof postgres>
let pool: Sql | undefined
let ready: Promise<Sql> | undefined

export function connect(): Sql {
  if (pool) return pool
  const url = process.env.DATABASE_URL
  if (!url) throw createError({ statusCode: 503, statusMessage: 'Service Unavailable', data: { noDatabase: true } })
  pool = postgres(url, {
    max: 5,
    connect_timeout: 3,
    onnotice: () => {},
    transform: postgres.camel,
    types: {
      // bigint and numeric come back as numbers: the ids and the sums of this app are far below 2^53.
      bigint: { to: 20, from: [20, 1700], serialize: String, parse: Number },
    },
  })
  return pool
}

// The schema is current before the first query of a process. A failure is retried by the next request.
export function database(): Promise<Sql> {
  if (!ready) {
    const sql = connect()
    ready = migrate(sql as any, migrations, (msg, attrs) => log('info', msg, attrs))
      .then(() => instrumentarSql(sql))
      .catch((error) => {
        ready = undefined
        throw error
      })
  }
  return ready
}

// Whether the database answers at all (the readiness probe): no migration, no pool that never connected.
export async function pingDatabase(): Promise<boolean> {
  try {
    await connect()`select 1`
    return true
  } catch {
    return false
  }
}
