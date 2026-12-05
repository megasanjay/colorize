import type { Client } from "@libsql/client/web";
import { migrations, type Migration } from "./migrations";

const getAppliedIds = async (client: Client) => {
  const { rows } = await client.execute("SELECT id FROM _migrations");
  return new Set(rows.map((row) => Number(row.id)));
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
  await client.execute(`CREATE TABLE IF NOT EXISTS _migrations (
    id         INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`);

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
