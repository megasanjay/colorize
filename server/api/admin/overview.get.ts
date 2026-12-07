const DAYS = 14;

const isoAgo = (ms: number) => new Date(Date.now() - ms).toISOString();

/** Totals and breakdowns for the admin page */
export default defineEventHandler(async (event): Promise<AdminOverview> => {
  requireAdmin(event);

  const day = 86_400_000;
  // Midnight UTC, DAYS - 1 days ago, so the chart covers whole days
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - (DAYS - 1));

  const db = await useDb("read");
  const [totals, sessions, modes, flags, days, ips, countries] = await db.batch(
    [
      {
        sql: `SELECT COUNT(*) AS games,
                  COUNT(flags) AS flagged,
                  SUM(created_at >= ?) AS games_24h,
                  SUM(created_at >= ?) AS games_7d,
                  COUNT(DISTINCT lower(player_name)) AS players,
                  COUNT(DISTINCT ip) AS ips
                FROM games`,
        args: [isoAgo(day), isoAgo(7 * day)],
      },
      {
        sql: "SELECT COUNT(*) AS started FROM game_sessions WHERE started_at >= ?",
        args: [isoAgo(day)],
      },
      `SELECT mode, COUNT(*) AS games, COUNT(flags) AS flagged,
           MAX(CASE WHEN flags IS NULL THEN score END) AS top_score,
           AVG(CASE WHEN flags IS NULL THEN score END) AS avg_score
         FROM games GROUP BY mode ORDER BY games DESC`,
      `SELECT reason.value AS flag, COUNT(*) AS games
         FROM games, json_each(games.flags) AS reason
         WHERE games.flags IS NOT NULL
         GROUP BY reason.value ORDER BY games DESC`,
      {
        sql: `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS games,
                  COUNT(flags) AS flagged
                FROM games WHERE created_at >= ?
                GROUP BY day`,
        args: [since.toISOString()],
      },
      `SELECT ip, COUNT(*) AS games, COUNT(flags) AS flagged,
           COUNT(DISTINCT lower(player_name)) AS names, MAX(score) AS top_score,
           MAX(created_at) AS last_seen, MAX(country) AS country
         FROM games WHERE ip IS NOT NULL
         GROUP BY ip ORDER BY games DESC, last_seen DESC LIMIT 10`,
      `SELECT country, COUNT(*) AS games
         FROM games GROUP BY country ORDER BY games DESC LIMIT 10`,
    ],
    "read",
  );

  const t = totals!.rows[0]!;
  const perDay = new Map(days!.rows.map((row) => [String(row.day), row]));

  return {
    totals: {
      games: Number(t.games),
      flagged: Number(t.flagged),
      games24h: Number(t.games_24h ?? 0),
      games7d: Number(t.games_7d ?? 0),
      started24h: Number(sessions!.rows[0]!.started),
      players: Number(t.players),
      ips: Number(t.ips),
    },
    modes: modes!.rows.map((row) => ({
      mode: String(row.mode),
      games: Number(row.games),
      flagged: Number(row.flagged),
      topScore: numberOrNull(row.top_score),
      avgScore:
        row.avg_score === null ? null : Math.round(Number(row.avg_score)),
    })),
    flags: flags!.rows.map((row) => ({
      flag: String(row.flag),
      games: Number(row.games),
    })),
    days: Array.from({ length: DAYS }, (_, i) => {
      const date = new Date(since.getTime() + i * day)
        .toISOString()
        .slice(0, 10);
      const row = perDay.get(date);
      return {
        day: date,
        games: Number(row?.games ?? 0),
        flagged: Number(row?.flagged ?? 0),
      };
    }),
    ips: ips!.rows.map((row) => ({
      ip: String(row.ip),
      games: Number(row.games),
      flagged: Number(row.flagged),
      names: Number(row.names),
      topScore: Number(row.top_score),
      lastSeen: String(row.last_seen),
      country: textOrNull(row.country),
    })),
    countries: countries!.rows.map((row) => ({
      country: textOrNull(row.country),
      games: Number(row.games),
    })),
  };
});
