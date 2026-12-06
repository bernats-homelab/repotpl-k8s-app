// Runs the built server (.output/server) as a child process against a fresh database, the way the platform runs it:
// DATABASE_URL in the environment, PORT and HOST set, no other configuration. Each test file gets its own database, so
// nothing here touches the database of make dev and the files do not share state.
import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import postgres from 'postgres'

const SERVER_ENTRY = join(process.cwd(), '.output/server/index.mjs')
// The administrator URL of the test Postgres (make integration sets it; the default is the compose database).
const ADMIN_URL = process.env.TEST_DATABASE_URL ?? 'postgres://app:app@127.0.0.1:5432/app'

export interface TestDatabase {
  url: string
  drop(): Promise<void>
}

export interface RunningServer {
  origin: string
  logs(): string
  stop(): Promise<void>
}

export async function createDatabase(): Promise<TestDatabase> {
  const name = `test_${randomBytes(6).toString('hex')}`
  await withAdmin((sql) => sql.unsafe(`create database ${name}`))
  const url = new URL(ADMIN_URL)
  url.pathname = `/${name}`
  return {
    url: url.toString(),
    drop: () => withAdmin((sql) => sql.unsafe(`drop database if exists ${name} with (force)`)),
  }
}

async function withAdmin(run: (sql: postgres.Sql) => Promise<unknown>): Promise<void> {
  const sql = postgres(ADMIN_URL, { max: 1, onnotice: () => {} })
  try {
    await run(sql)
  } finally {
    await sql.end()
  }
}

// Starts the server and returns once /healthz answers. Without databaseUrl the process has no DATABASE_URL at all.
export async function startServer(options: { databaseUrl?: string } = {}): Promise<RunningServer> {
  if (!existsSync(SERVER_ENTRY)) throw new Error(`${SERVER_ENTRY} is missing: run make build-app first`)
  const port = await freePort()
  const env: NodeJS.ProcessEnv = { PATH: process.env.PATH, NODE_ENV: 'production', HOST: '127.0.0.1', PORT: String(port) }
  if (options.databaseUrl) env.DATABASE_URL = options.databaseUrl
  const child = spawn(process.execPath, ['--disable-warning=DEP0205', SERVER_ENTRY], {
    env,
    cwd: process.cwd(),
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  child.stdout?.on('data', (chunk: Buffer) => (output += chunk))
  child.stderr?.on('data', (chunk: Buffer) => (output += chunk))
  const origin = `http://127.0.0.1:${port}`
  const server: RunningServer = { origin, logs: () => output, stop: () => stopChild(child) }
  try {
    await waitFor(async () => (await fetch(`${origin}/healthz`)).ok, `${origin}/healthz`)
  } catch (error) {
    await server.stop()
    throw new Error(`${(error as Error).message}\n${output}`)
  }
  return server
}

// A port nothing listens on: the connection to it is refused at once.
export async function closedPort(): Promise<number> {
  return freePort()
}

export async function waitFor(check: () => Promise<boolean>, what: string, timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    try {
      if (await check()) return
    } catch {
      // not up yet
    }
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address()
      probe.close(() => {
        if (address && typeof address === 'object') resolve(address.port)
        else reject(new Error('no free port'))
      })
    })
  })
}

function stopChild(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve()
  return new Promise((resolve) => {
    const kill = setTimeout(() => child.kill('SIGKILL'), 5_000)
    child.once('exit', () => {
      clearTimeout(kill)
      resolve()
    })
    child.kill('SIGTERM')
  })
}
