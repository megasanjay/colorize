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
  rounds: z
    .array(
      z.object({
        result: z.enum(["correct", "wrong", "timeout"]),
        score: z.int().min(0),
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

  if (!isCompleteGame(body.mode, body.rounds)) {
    throw createError({ statusCode: 400, statusMessage: "Incomplete game" });
  }

  // Each round's score must be one the game could have produced
  const configs = roundConfigs(body.mode, body.rounds);
  body.rounds.forEach((r, i) => {
    const valid =
      r.result === "correct"
        ? isPossibleScore(configs[i]!, r.score)
        : r.score === 0;
    if (!valid) {
      throw createError({
        statusCode: 400,
        statusMessage: `Invalid score for round ${i + 1}`,
      });
    }
  });

  const score = body.rounds.reduce((sum, r) => sum + r.score, 0);
  const correct = body.rounds.filter((r) => r.result === "correct").length;

  const db = await useDb("write");

  // The id must come from /api/games/start, long enough ago to play these rounds
  const { rows } = await db.execute({
    sql: `SELECT (julianday('now') - julianday(started_at)) * 86400000 AS elapsed_ms
          FROM game_sessions WHERE id = ?`,
    args: [body.id],
  });
  const elapsedMs = rows[0] ? Number(rows[0].elapsed_ms) : undefined;
  if (elapsedMs === undefined) {
    throw createError({ statusCode: 400, statusMessage: "Unknown game" });
  }
  if (elapsedMs > SESSION_MAX_AGE_HOURS * 3_600_000) {
    throw createError({ statusCode: 400, statusMessage: "Game expired" });
  }
  if (
    elapsedMs + SESSION_DURATION_SLACK_MS <
    minGameDurationMs(body.mode, body.rounds)
  ) {
    throw createError({
      statusCode: 400,
      statusMessage: "Game finished too quickly",
    });
  }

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
          JSON.stringify(body.rounds),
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
