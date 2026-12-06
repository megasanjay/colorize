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
];
