export default defineEventHandler(async () => {
  const sql = await database()
  return await sql`select id, title, created_at from note order by id desc limit 100`
})
