// OpenTelemetry of the app, loaded before the server:
//   node --import ./otel/instrumentation.mjs .output/server/index.mjs
//
// Traces and metrics go over OTLP (http/protobuf) to OTEL_EXPORTER_OTLP_ENDPOINT. Without an endpoint nothing is turned
// on. Logs do NOT go over OTLP: the app writes JSON lines to stdout (with trace_id) and the cluster's collector reads the
// pod logs; sending both would duplicate them. The rest follows the SDK's standard variables (OTEL_SERVICE_NAME,
// OTEL_RESOURCE_ATTRIBUTES, OTEL_METRIC_EXPORT_INTERVAL, OTEL_TRACES_SAMPLER...).
import { register } from 'node:module'
import { createAddHookMessageChannel } from 'import-in-the-middle'

const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT
const disabled = process.env.OTEL_SDK_DISABLED === 'true'

function log(level, msg) {
  console.log(JSON.stringify({ time: new Date().toISOString(), level, msg }))
}

if (!endpoint || disabled) {
  log('info', 'OpenTelemetry is off: set OTEL_EXPORTER_OTLP_ENDPOINT to turn it on')
} else {
  // An ESM hook only for the modules the instrumentations ask for (here node:http).
  const { registerOptions, waitForAllMessagesAcknowledged } = createAddHookMessageChannel()
  register('import-in-the-middle/hook.mjs', import.meta.url, registerOptions)

  const { NodeSDK } = await import('@opentelemetry/sdk-node')
  const { OTLPTraceExporter } = await import('@opentelemetry/exporter-trace-otlp-proto')
  const { OTLPMetricExporter } = await import('@opentelemetry/exporter-metrics-otlp-proto')
  const { PeriodicExportingMetricReader } = await import('@opentelemetry/sdk-metrics')
  const { HttpInstrumentation } = await import('@opentelemetry/instrumentation-http')
  const { UndiciInstrumentation } = await import('@opentelemetry/instrumentation-undici')
  const { RuntimeNodeInstrumentation } = await import('@opentelemetry/instrumentation-runtime-node')
  const { resourceFromAttributes } = await import('@opentelemetry/resources')

  const sdk = new NodeSDK({
    // OTEL_SERVICE_NAME and OTEL_RESOURCE_ATTRIBUTES (the env detector) take precedence.
    resource: resourceFromAttributes({
      'service.name': process.env.OTEL_SERVICE_NAME ?? 'app-template',
      'service.version': process.env.NUXT_APP_VERSION ?? 'dev',
    }),
    traceExporter: new OTLPTraceExporter(),
    metricReaders: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter(),
        exportIntervalMillis: Number(process.env.OTEL_METRIC_EXPORT_INTERVAL) || 60_000,
      }),
    ],
    instrumentations: [
      new HttpInstrumentation({
        // Only the API: probes, assets and the app shell are noise.
        ignoreIncomingRequestHook: (req) => !req.url?.startsWith('/api/'),
      }),
      new UndiciInstrumentation(),
      new RuntimeNodeInstrumentation(),
    ],
  })
  sdk.start()
  await waitForAllMessagesAcknowledged()
  log('info', `OpenTelemetry is on: traces and metrics to ${endpoint}`)

  process.once('SIGTERM', () => {
    sdk.shutdown().catch((error) => log('error', `OpenTelemetry: failed to shut down: ${error}`))
  })
}
