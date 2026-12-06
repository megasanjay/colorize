/**
 * Start a game: issue its id and remember when. A score can only be sent for
 * an id from here, and only once enough time has passed to play the rounds.
 */
export default defineEventHandler(async () => {
  const id = crypto.randomUUID();

  const db = await useDb("write");
  await db.batch(
    [
      {
        sql: "INSERT INTO game_sessions (id) VALUES (?)",
        args: [id],
      },
      // Sessions are only needed until their score is sent
      {
        sql: `DELETE FROM game_sessions
            WHERE started_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?)`,
        args: [`-${SESSION_MAX_AGE_HOURS} hours`],
      },
    ],
    "write",
  );

  return { id };
});
