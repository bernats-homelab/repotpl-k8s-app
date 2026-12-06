// The origin of the server that global-setup.ts started for this run.
export function origin(): string {
  const value = process.env.E2E_ORIGIN
  if (!value) throw new Error('E2E_ORIGIN is not set: the global setup did not run')
  return value
}
