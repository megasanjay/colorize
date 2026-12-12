import { z } from "zod";

/** Pointer positions: thousandths of the grid or circle, so a little past ±1000 */
const position = z.int().min(-100_000).max(100_000);

const tapSchema = z.object({
  type: z.enum(["mouse", "touch", "pen"]),
  x: position,
  y: position,
  cx: position,
  cy: position,
  hold: z.int().min(0).max(600_000).nullable(),
  width: z.number().min(0).max(10_000),
  height: z.number().min(0).max(10_000),
  pressure: z.number().min(0).max(1),
});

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
        tap: tapSchema.nullable().optional(),
        keyboard: z.boolean().optional(),
        // Flattened [ms, key, ...] arrow presses
        keys: z
          .array(z.int().min(0).max(60_000))
          .max(MAX_KEYS_PER_ROUND * 2)
          .refine(
            (keys) =>
              keys.length % 2 === 0 &&
              keys.every((n, i) => i % 2 === 0 || n < ARROW_KEYS.length),
          )
          .optional(),
        // Flattened [ms, x, y, ...] samples
        trail: z
          .array(position)
          .max(MAX_TRAIL_SAMPLES_PER_ROUND * 3)
          .refine((trail) => trail.length % 3 === 0)
          .optional(),
      }),
    )
    .min(1)
    .max(ENDLESS_MAX_ROUNDS)
    .refine(
      (rounds) =>
        rounds.reduce((n, r) => n + (r.trail?.length ?? 0), 0) <=
        MAX_TRAIL_SAMPLES_PER_GAME * 3,
      "Too much pointer data",
    ),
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

  // Never rejected for these: a flagged game is saved but kept off the leaderboard
  const flags = inputFlags(rounds.map((r, i) => ({ ...r, ...body.rounds[i] })));
  const input = body.rounds.map(({ tap, keyboard, keys, trail }) => ({
    tap,
    keyboard,
    keys,
    trail,
  }));

  const score = rounds.reduce((sum, r) => sum + r.score, 0);
  const correct = rounds.filter((r) => r.result === "correct").length;

  const info = getRequestInfo(event);

  const [, rankResult] = await db.batch(
    [
      {
        // Re-submitting the same game is a no-op
        sql: `INSERT OR IGNORE INTO games (
                id, player_name, mode, score, correct, rounds, duration_ms,
                ip, user_agent, accept_language, country, region, city, device,
                input, flags
              )
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
          JSON.stringify(input),
          flags.length ? JSON.stringify(flags) : null,
        ],
      },
      {
        // Rank and score of what was saved first, if this is a re-submission.
        // A flagged game gets the rank it would have, so nothing gives it away.
        sql: `SELECT score,
                (SELECT COUNT(*) + 1 FROM games
                 WHERE mode = saved.mode AND flags IS NULL
                   AND score > saved.score) AS rank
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
