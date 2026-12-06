// The shape of every response of the API. Test-only: zod is a dev dependency, the app itself does not validate with it.
// tests/contract checks each route's sample against these schemas.
import { z } from 'zod'

export const note = z.object({
  id: z.number().int().positive(),
  title: z.string().min(1).max(200),
  createdAt: z.coerce.date(),
})

export const noteList = z.array(note)

export const problem = z.object({
  statusCode: z.number().int(),
  statusMessage: z.string(),
})
