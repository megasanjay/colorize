import { z } from "zod";

const querySchema = z.object({
  mode: z.enum(GAME_MODES).default("standard"),
});

export default defineEventHandler(
  async (event): Promise<LeaderboardEntry[]> => {
    const { mode } = await getValidatedQuery(event, querySchema.parse);
    const db = await useDb("read");
    const { rows } = await db.execute({
      sql: `SELECT player_name, score, correct, created_at
            FROM games
            WHERE mode = ? AND flags IS NULL
            ORDER BY score DESC, created_at ASC
            LIMIT 50`,
      args: [mode],
    });

    setResponseHeader(event, "Cache-Control", "public, max-age=10");

    return rows.map((row, index) => ({
      rank: index + 1,
      // Names saved before filtering existed may still be offensive
      name: censorName(String(row.player_name)),
      score: Number(row.score),
      correct: Number(row.correct),
      createdAt: String(row.created_at),
    }));
  },
);
