// Starts the migrations in the background at boot: the server answers /healthz at once, and /readyz is 200 only when the
// database answers (it does not wait for the schema). A missing DATABASE_URL is logged, not fatal.
export default defineNitroPlugin(() => {
  if (!process.env.DATABASE_URL) {
    log('warn', 'DATABASE_URL is not set: the app runs without its database', {})
    return
  }
  const retry = async (attempt: number): Promise<void> => {
    try {
      await database()
    } catch (error) {
      const wait = Math.min(30, 2 ** attempt)
      log('warn', 'database not ready, retrying', { attempt, waitSeconds: wait, error: String(error) })
      setTimeout(() => void retry(attempt + 1), wait * 1000).unref()
    }
  }
  void retry(0)
})
