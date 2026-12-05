import type { Client } from "@libsql/client/web";
import { migrations, type Migration } from "./migrations";

/**
 * Create the bookkeeping table if needed and read which migrations have run.
 * One "write" batch, so both run on the primary in a single transaction: a
 * plain execute() can be served by a replica that has not yet seen the table
 * or the latest rows.
 */
const getAppliedIds = async (client: Client) => {
  const [, selected] = await client.batch(
    [
      `CREATE TABLE IF NOT EXISTS _migrations (
        id         INTEGER PRIMARY KEY,
        name       TEXT NOT NULL,
        applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`,
      "SELECT id FROM _migrations",
    ],
    "write",
  );
  return new Set(selected?.rows.map((row) => Number(row.id)));
};

/**
 * Inserting the bookkeeping row first means that if another server process
 * applies the same migration at the same time, the primary key conflict rolls
 * back this whole batch instead of running the statements twice.
 */
const applyMigration = (client: Client, migration: Migration) =>
  client.batch(
    [
      {
        sql: "INSERT INTO _migrations (id, name) VALUES (?, ?)",
        args: [migration.id, migration.name],
      },
      ...migration.statements,
    ],
    "write",
  );

/** Apply every migration that has not run yet, in id order. */
export const migrate = async (client: Client) => {
  const applied = await getAppliedIds(client);
  const pending = migrations
    .filter((migration) => !applied.has(migration.id))
    .sort((a, b) => a.id - b.id);

  for (const migration of pending) {
    try {
      await applyMigration(client, migration);
    } catch (error) {
      // Another process got there first: fine. Anything else is a real failure.
      if (!(await getAppliedIds(client)).has(migration.id)) {
        throw new Error(
          `Migration ${migration.id} (${migration.name}) failed`,
          { cause: error },
        );
      }
    }
  }
};
