// Request validation for the API: every route reads its input through these helpers, so a bad request is a 400 with
// the field named, never a database error. Nitro auto-imports them.
export class InputError extends Error {
  readonly field: string
  readonly reason: string

  constructor(field: string, reason: string) {
    super(`${field} ${reason}`)
    this.field = field
    this.reason = reason
  }
}

export function text(value: unknown, field: string, { max = 200 }: { max?: number } = {}): string {
  if (typeof value !== 'string') throw new InputError(field, 'must be a string')
  const trimmed = value.trim()
  if (trimmed.length === 0) throw new InputError(field, 'must not be empty')
  if (trimmed.length > max) throw new InputError(field, `must have at most ${max} characters`)
  return trimmed
}

export function id(value: unknown, field = 'id'): number {
  const number = typeof value === 'string' && /^[0-9]{1,18}$/.test(value) ? Number(value) : Number.NaN
  if (!Number.isSafeInteger(number) || number < 1) throw new InputError(field, 'must be a positive integer')
  return number
}
