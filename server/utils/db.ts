import { createClient, type Client } from "@libsql/client/web";

const clients: Partial<Record<"read" | "write", Client>> = {};
let schemaReady: Promise<unknown> | undefined;

const getClient = (access: "read" | "write") => {
  const url = process.env.DATABASE_URL;
  const authToken =
    access === "write"
      ? process.env.DATABASE_FULL_ACCESS_TOKEN
      : (process.env.DATABASE_READ_ONLY_TOKEN ??
        process.env.DATABASE_FULL_ACCESS_TOKEN);

  if (!url || !authToken) {
    throw createError({
      statusCode: 503,
      statusMessage: "Database is not configured",
    });
  }

  clients[access] ??= createClient({ url, authToken });
  return clients[access];
};

/** Create tables on first use. Runs once per server process. */
const ensureSchema = () => {
  schemaReady ??= getClient("write")
    .batch(
      [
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
      "write",
    )
    .catch((error) => {
      schemaReady = undefined;
      throw error;
    });
  return schemaReady;
};

/**
 * libSQL client for Bunny Database. Use 'read' for queries so they can be
 * served by replicas with the read-only token; 'write' for inserts.
 */
export const useDb = async (access: "read" | "write" = "read") => {
  await ensureSchema();
  return getClient(access);
};
