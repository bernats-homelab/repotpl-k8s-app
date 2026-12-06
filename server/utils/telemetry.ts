// The spans of the app: the database queries and the errors. The HTTP span itself comes from the instrumentation
// (otel/instrumentation.mjs); server/plugins/telemetry.ts names it after the route.
import { SpanKind, SpanStatusCode, trace, type Span, type Tracer } from '@opentelemetry/api'

const tracer: Tracer = trace.getTracer('app-template')

// Records an error on a span and fails it. Used for every 5xx and every failed query.
export function registrarErro(span: Span | undefined, error: unknown): void {
  if (!span) return
  span.recordException(error instanceof Error ? error : new Error(String(error)))
  span.setStatus({ code: SpanStatusCode.ERROR, message: error instanceof Error ? error.message : String(error) })
}

// `SELECT note`, `INSERT note`: the verb and the table, never the values (the statement itself is not recorded).
export function nomeDoSpan(query: string): string {
  const match = /^\s*(select|insert|update|delete)\b[\s\S]*?\b(?:from|into|update)\s+([a-z_]+)/i.exec(query)
  return match ? `${match[1].toUpperCase()} ${match[2]}` : 'SQL'
}

// Wraps the tagged-template function of a postgres.js connection: every query becomes a CLIENT span. Transactions and
// the other methods pass through unchanged.
export function instrumentarSql<T extends (...args: any[]) => any>(sql: T): T {
  return new Proxy(sql, {
    apply(target, thisArg, args) {
      const [strings] = args
      if (!Array.isArray(strings)) return Reflect.apply(target, thisArg, args)
      const name = nomeDoSpan((strings as string[]).join('?'))
      return tracer.startActiveSpan(name, { kind: SpanKind.CLIENT, attributes: { 'db.system': 'postgresql' } }, async (span) => {
        try {
          return await Reflect.apply(target, thisArg, args)
        } catch (error) {
          registrarErro(span, error)
          throw error
        } finally {
          span.end()
        }
      })
    },
    get(target, prop) {
      const value = Reflect.get(target, prop)
      return typeof value === 'function' ? value.bind(target) : value
    },
  }) as T
}

// True when the failure is the database being unreachable (a dropped connection, a refused one, a shutdown), so the
// request answers 503 like the start without a database.
const CONEXAO = new Set(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'CONNECT_TIMEOUT', 'EPIPE', '57P01', '57P03', '08000', '08003', '08006'])
export function ehFalhaDeConexao(error: unknown, depth = 0): boolean {
  if (!error || typeof error !== 'object' || depth > 5) return false
  const { code, cause, errors } = error as { code?: string; cause?: unknown; errors?: unknown[] }
  if (code && CONEXAO.has(code)) return true
  if (ehFalhaDeConexao(cause, depth + 1)) return true
  return Array.isArray(errors) && errors.some((inner) => ehFalhaDeConexao(inner, depth + 1))
}
