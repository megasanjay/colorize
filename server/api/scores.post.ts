import { z } from "zod";

const bodySchema = z.object({
  id: z.uuid(),
  name: z
    .string()
    .trim()
    .min(1)
    .max(24)
    .refine((name) => !isOffensiveName(name), OFFENSIVE_NAME_MESSAGE),
  // Optional so a page loaded before endless mode existed can still submit
  mode: z.enum(GAME_MODES).default("standard"),
  // Only the picks: the server replays the rounds and scores them itself
  rounds: z
    .array(
      z.object({
        pick: z.int().min(0).nullable(),
        ms: z.int().min(0),
      }),
    )
    .min(1)
    .max(ENDLESS_MAX_ROUNDS),
  // Optional so a page loaded before this field existed can still submit
  device: z
    .object({
      screenWidth: z.int().min(0).max(100_000),
      screenHeight: z.int().min(0).max(100_000),
      viewportWidth: z.int().min(0).max(100_000),
      viewportHeight: z.int().min(0).max(100_000),
      pixelRatio: z.number().min(0).max(100),
      timezone: z.string().max(64),
      language: z.string().max(35),
      touchPoints: z.int().min(0).max(1000),
      coarsePointer: z.boolean(),
    })
    .optional(),
});

export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, bodySchema.parse);

  const db = await useDb("write");

  // The id must come from /api/games/start, and the rounds are drawn from its seed
  const { rows } = await db.execute({
    sql: `SELECT seed, (julianday('now') - julianday(started_at)) * 86400000 AS elapsed_ms
          FROM game_sessions WHERE id = ?`,
    args: [body.id],
  });
  const session = rows[0];
  if (!session?.seed) {
    throw createError({ statusCode: 400, statusMessage: "Unknown game" });
  }
  const elapsedMs = Number(session.elapsed_ms);
  if (elapsedMs > SESSION_MAX_AGE_HOURS * 3_600_000) {
    throw createError({ statusCode: 400, statusMessage: "Game expired" });
  }

  const rounds = replayGame(body.mode, String(session.seed), body.rounds);

  if (!isCompleteGame(body.mode, rounds)) {
    throw createError({ statusCode: 400, statusMessage: "Incomplete game" });
  }
  // The picks' times can't add up to more time than has passed since the start
  if (elapsedMs + SESSION_DURATION_SLACK_MS < playTimeMs(rounds)) {
    throw createError({
      statusCode: 400,
      statusMessage: "Game finished too quickly",
    });
  }

  const score = rounds.reduce((sum, r) => sum + r.score, 0);
  const correct = rounds.filter((r) => r.result === "correct").length;

  const info = getRequestInfo(event);

  const [, rankResult] = await db.batch(
    [
      {
        // Re-submitting the same game is a no-op
        sql: `INSERT OR IGNORE INTO games (
                id, player_name, mode, score, correct, rounds, duration_ms,
                ip, user_agent, accept_language, country, region, city, device
              )
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          body.id,
          body.name,
          body.mode,
          score,
          correct,
          JSON.stringify(rounds),
          Math.round(elapsedMs),
          info.ip,
          info.userAgent,
          info.acceptLanguage,
          info.country,
          info.region,
          info.city,
          body.device ? JSON.stringify(body.device) : null,
        ],
      },
      {
        // Rank and score of what was saved first, if this is a re-submission
        sql: `SELECT score,
                (SELECT COUNT(*) + 1 FROM games
                 WHERE mode = saved.mode AND score > saved.score) AS rank
              FROM games AS saved WHERE id = ?`,
        args: [body.id],
      },
    ],
    "write",
  );

  const saved = rankResult?.rows[0];
  return {
    score: Number(saved?.score ?? score),
    rank: Number(saved?.rank ?? 0),
  };
});
