import { z } from "zod";

const bodySchema = z.object({
  ids: z.array(z.string().min(1).max(64)).min(1).max(ADMIN_MAX_BATCH),
  /**
   * true: hide from the leaderboard. false: put back on it, clearing every
   * flag, automatic ones included.
   */
  hidden: z.boolean(),
});

/** Hide games from the leaderboard, or put them back, without deleting them */
export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const { ids, hidden } = await readValidatedBody(event, bodySchema.parse);

  const db = await useDb("write");
  // A game that is already flagged keeps its reasons when hidden
  const result = await db.execute({
    sql: hidden
      ? `UPDATE games SET flags = ?
         WHERE flags IS NULL AND id IN (SELECT value FROM json_each(?))`
      : `UPDATE games SET flags = NULL
         WHERE flags IS NOT NULL AND id IN (SELECT value FROM json_each(?))`,
    args: hidden
      ? [JSON.stringify([ADMIN_HIDDEN_FLAG]), JSON.stringify(ids)]
      : [JSON.stringify(ids)],
  });

  return { changed: result.rowsAffected };
});
