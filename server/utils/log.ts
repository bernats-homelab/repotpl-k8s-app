// One JSON line per event on stdout. The platform's collector reads the pod logs; the trace id of the active span, when
// there is one, joins a log line to its trace. Nothing is sent over OTLP from here.
import { trace } from '@opentelemetry/api'

export type Level = 'debug' | 'info' | 'warn' | 'error'

export function log(level: Level, msg: string, attrs: Record<string, unknown> = {}): void {
  const span = trace.getActiveSpan()?.spanContext()
  const line = {
    time: new Date().toISOString(),
    level,
    msg,
    ...(span ? { trace_id: span.traceId, span_id: span.spanId } : {}),
    ...attrs,
  }
  const out = level === 'error' || level === 'warn' ? console.error : console.log
  out(JSON.stringify(line))
}
