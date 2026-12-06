export default defineEventHandler(async (event) => {
  const body = await readBody(event).catch(() => undefined)
  let title: string
  try {
    title = text(body?.title, 'title', { max: 200 })
  } catch (error) {
    if (error instanceof InputError) throw createError({ statusCode: 400, statusMessage: error.message })
    throw error
  }
  const sql = await database()
  const [row] = await sql`insert into note (title) values (${title}) returning id, title, created_at`
  setResponseStatus(event, 201)
  return row
})
