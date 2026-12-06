export default defineEventHandler(async (event) => {
  let noteId: number
  try {
    noteId = id(getRouterParam(event, 'id'))
  } catch (error) {
    if (error instanceof InputError) throw createError({ statusCode: 400, statusMessage: error.message })
    throw error
  }
  const sql = await database()
  const removed = await sql`delete from note where id = ${noteId} returning id`
  if (removed.length === 0) throw createError({ statusCode: 404, statusMessage: 'Not Found' })
  setResponseStatus(event, 204)
  return ''
})
