import { z } from "zod";
import type { InValue } from "@libsql/client/web";

const querySchema = z.object({
  mode: z.enum([...GAME_MODES, "all"]).default("all"),
  /** "keyboard": on the leaderboard, with at least one keyboard pick */
  status: z.enum(["all", "listed", "flagged", "keyboard"]).default("all"),
  /** Only games with this flag reason */
  flag: z.string().max(64).optional(),
  /** Part of a name, or a whole IP or game id */
  search: z.string().trim().max(100).default(""),
  sort: z.enum(["recent", "score"]).default("recent"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

/** Saved games with everything stored about them, for the admin page */
export default defineEventHandler(async (event): Promise<AdminGamesPage> => {
  requireAdmin(event);
  const query = await getValidatedQuery(event, querySchema.parse);

  const where: string[] = [];
  const args: InValue[] = [];
  if (query.mode !== "all") {
    where.push("mode = ?");
    args.push(query.mode);
  }
  if (query.status === "listed") where.push("flags IS NULL");
  if (query.status === "flagged") where.push("flags IS NOT NULL");
  if (query.status === "keyboard") {
    where.push(
      `flags IS NULL AND EXISTS (
        SELECT 1 FROM json_each(games.input)
        WHERE json_extract(value, '$.keyboard') = 1
      )`,
    );
  }
  if (query.flag) {
    where.push("EXISTS (SELECT 1 FROM json_each(games.flags) WHERE value = ?)");
    args.push(query.flag);
  }
  if (query.search) {
    where.push("(instr(lower(player_name), lower(?)) > 0 OR ip = ? OR id = ?)");
    args.push(query.search, query.search, query.search);
  }
  const filter = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const order =
    query.sort === "score" ? "score DESC, created_at DESC" : "created_at DESC";

  const db = await useDb("read");
  const [page, count] = await db.batch(
    [
      {
        sql: `SELECT ${ADMIN_GAME_COLUMNS} FROM games ${filter}
              ORDER BY ${order} LIMIT ? OFFSET ?`,
        args: [...args, ADMIN_PAGE_SIZE, (query.page - 1) * ADMIN_PAGE_SIZE],
      },
      { sql: `SELECT COUNT(*) AS total FROM games ${filter}`, args },
    ],
    "read",
  );

  return {
    games: page!.rows.map(toAdminGame),
    total: Number(count!.rows[0]!.total),
  };
});
