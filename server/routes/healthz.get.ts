// Liveness: the process runs. It does not touch the database, so a database outage never restarts the pod.
export default defineEventHandler((event) => {
  setResponseHeader(event, 'content-type', 'text/plain')
  return 'ok'
})
