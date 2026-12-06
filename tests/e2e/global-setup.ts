// Starts the built server against a fresh database for the whole run and stops it after. The origin goes to the tests
// through E2E_ORIGIN (read when a test runs, not when the config loads).
import { createDatabase, startServer } from '../integration/support/environment.ts'

export default async function globalSetup(): Promise<() => Promise<void>> {
  const database = await createDatabase()
  const server = await startServer({ databaseUrl: database.url })
  process.env.E2E_ORIGIN = server.origin
  return async () => {
    await server.stop()
    await database.drop()
  }
}
