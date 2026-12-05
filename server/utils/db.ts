import { createClient, type Client } from "@libsql/client/web";
import { migrate } from "../database/migrate";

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

/** Apply pending migrations on first use. Runs once per server process. */
const ensureSchema = () => {
  schemaReady ??= migrate(getClient("write")).catch((error) => {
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
