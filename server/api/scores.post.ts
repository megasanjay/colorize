import { z } from "zod";

const bodySchema = z.object({
  id: z.uuid(),
  name: z
    .string()
    .trim()
    .min(1)
    .max(24)
    .refine((name) => !isOffensiveName(name), OFFENSIVE_NAME_MESSAGE),
  rounds: z
    .array(
      z.object({
        result: z.enum(["correct", "wrong", "timeout"]),
        score: z.int().min(0),
      }),
    )
    .length(TOTAL_ROUNDS),
});

export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, bodySchema.parse);

  // Each round's score must be one the game could have produced
  body.rounds.forEach((r, i) => {
    const { multiplier } = DIFFICULTIES[difficultyForRound(i + 1)];
    const valid =
      r.result === "correct"
        ? r.score % multiplier === 0 &&
          r.score >= minRoundScore(i + 1) &&
          r.score <= maxRoundScore(i + 1)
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
  const [, rankResult] = await db.batch(
    [
      {
        // Re-submitting the same game is a no-op
        sql: `INSERT OR IGNORE INTO games (id, player_name, mode, score, correct, rounds)
            VALUES (?, ?, 'standard', ?, ?, ?)`,
        args: [body.id, body.name, score, correct, JSON.stringify(body.rounds)],
      },
      {
        sql: `SELECT COUNT(*) + 1 AS rank FROM games WHERE mode = 'standard' AND score > ?`,
        args: [score],
      },
    ],
    "write",
  );

  return { score, rank: Number(rankResult?.rows[0]?.rank ?? 0) };
});
