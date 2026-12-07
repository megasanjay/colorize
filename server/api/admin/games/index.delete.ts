import { z } from "zod";

const bodySchema = z.object({
  ids: z.array(z.string().min(1).max(64)).min(1).max(ADMIN_MAX_BATCH),
});

/** Delete games for good */
export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const { ids } = await readValidatedBody(event, bodySchema.parse);

  const db = await useDb("write");
  const result = await db.execute({
    sql: "DELETE FROM games WHERE id IN (SELECT value FROM json_each(?))",
    args: [JSON.stringify(ids)],
  });

  return { deleted: result.rowsAffected };
});
