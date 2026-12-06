// Ties the HTTP span to its route and turns a lost database into a 503 (the same answer as a missing database). Server
// errors are recorded on the span and logged once, with the route.
import { context, trace } from '@opentelemetry/api'
import { RPCType, getRPCMetadata } from '@opentelemetry/core'
import type { H3Event } from 'h3'

function nameRoute(event: H3Event) {
  const route = (event.context.matchedRoute as { path?: string } | undefined)?.path
  if (!route) return
  const span = trace.getActiveSpan()
  span?.updateName(`${event.method} ${route}`)
  span?.setAttribute('http.route', route)
  const rpc = getRPCMetadata(context.active())
  if (rpc?.type === RPCType.HTTP) rpc.route = route
}

export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('beforeResponse', nameRoute)

  // Error responses (4xx included) do not pass beforeResponse. This hook runs before the error handler builds the response,
  // with the same error object.
  nitro.hooks.hook('error', (error, { event }) => {
    if (event) nameRoute(event)
    if (ehFalhaDeConexao(error)) {
      Object.assign(error, {
        statusCode: 503,
        statusMessage: 'Service Unavailable',
        message: 'The database is unavailable',
        data: { noDatabase: true },
        unhandled: false,
      })
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500
    if (status < 500) return
    registrarErro(trace.getActiveSpan(), error)
    log('error', error.message, { path: event?.path, method: event?.method, status })
  })
})
