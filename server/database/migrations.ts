import type { InStatement } from "@libsql/client/web";

export interface Migration {
  /** Sequential, starting at 1. Never reorder, renumber or edit a released migration. */
  id: number;
  /** Short description, stored in the `_migrations` table. */
  name: string;
  /** Run in order, in one write transaction, together with the bookkeeping row. */
  statements: InStatement[];
}

/**
 * Database migrations, oldest first. To change the schema, append a new
 * migration with the next id; it runs automatically on the next server start.
 */
export const migrations: Migration[] = [
  {
    id: 1,
    name: "create games",
    // IF NOT EXISTS: databases created before migrations already have this table
    statements: [
      `CREATE TABLE IF NOT EXISTS games (
        id          TEXT PRIMARY KEY,
        player_name TEXT NOT NULL,
        mode        TEXT NOT NULL DEFAULT 'standard',
        score       INTEGER NOT NULL,
        correct     INTEGER NOT NULL,
        rounds      TEXT NOT NULL,
        created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`,
      `CREATE INDEX IF NOT EXISTS games_mode_score_idx ON games (mode, score DESC, created_at)`,
    ],
  },
  {
    id: 2,
    name: "create game sessions",
    // One row per game the server has started; scores can only be sent for these
    statements: [
      `CREATE TABLE game_sessions (
        id         TEXT PRIMARY KEY,
        started_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`,
      `CREATE INDEX game_sessions_started_at_idx ON game_sessions (started_at)`,
    ],
  },
  {
    id: 3,
    name: "add submission details to games",
    // Kept for spotting cheating; never returned by the public API
    statements: [
      // Milliseconds from /api/games/start to the score arriving, by the server's clock
      `ALTER TABLE games ADD COLUMN duration_ms INTEGER`,
      `ALTER TABLE games ADD COLUMN ip TEXT`,
      `ALTER TABLE games ADD COLUMN user_agent TEXT`,
      `ALTER TABLE games ADD COLUMN accept_language TEXT`,
      // From Vercel's geolocation headers
      `ALTER TABLE games ADD COLUMN country TEXT`,
      `ALTER TABLE games ADD COLUMN region TEXT`,
      `ALTER TABLE games ADD COLUMN city TEXT`,
      // JSON reported by the browser (screen, timezone...); can be faked
      `ALTER TABLE games ADD COLUMN device TEXT`,
      `CREATE INDEX games_ip_idx ON games (ip)`,
    ],
  },
  {
    id: 4,
    name: "add seed to game sessions",
    // The seed every round is drawn from, so the server can replay the game.
    // Sessions from before this have none and can no longer be submitted.
    statements: [`ALTER TABLE game_sessions ADD COLUMN seed TEXT`],
  },
  {
    id: 5,
    name: "add pointer input and flags to games",
    statements: [
      // JSON per round: how each circle was picked and the pointer's path
      `ALTER TABLE games ADD COLUMN input TEXT`,
      // JSON array of reasons the game looks automated; flagged games stay
      // off the leaderboard. Null when nothing was found.
      `ALTER TABLE games ADD COLUMN flags TEXT`,
    ],
  },
];
