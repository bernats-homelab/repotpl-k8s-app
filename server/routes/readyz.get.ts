// Readiness: 200 when the database answers, 503 otherwise, with no body (docs/adr/033). The pod leaves the Service
// while the database is down and comes back by itself.
export default defineEventHandler(async (event) => {
  if (await pingDatabase()) {
    setResponseStatus(event, 200)
  } else {
    setResponseStatus(event, 503)
  }
  return ''
})
