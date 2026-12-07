import { createHash, timingSafeEqual } from "node:crypto";
import type { Row } from "@libsql/client/web";
import type { H3Event } from "h3";

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Admin routes take NUXT_ADMIN_TOKEN as a bearer token. While no token is
 * set they answer 404, as if they did not exist.
 */
export const requireAdmin = (event: H3Event) => {
  const { adminToken } = useRuntimeConfig(event);
  if (!adminToken) throw createError({ statusCode: 404 });

  const header = getRequestHeader(event, "authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  // Hashing first gives equal lengths, so the comparison leaks nothing
  if (!token || !timingSafeEqual(digest(token), digest(String(adminToken)))) {
    throw createError({ statusCode: 401, statusMessage: "Wrong admin token" });
  }

  setResponseHeader(event, "Cache-Control", "no-store");
};

export const textOrNull = (value: unknown) =>
  value === null || value === undefined ? null : String(value);

export const numberOrNull = (value: unknown) =>
  value === null || value === undefined ? null : Number(value);

export const parseJson = <T>(value: unknown): T | null => {
  if (value === null || value === undefined) return null;
  try {
    return JSON.parse(String(value)) as T;
  } catch {
    return null;
  }
};

/** Columns toAdminGame reads, for a query on `games` */
export const ADMIN_GAME_COLUMNS = `
  id, player_name, mode, score, correct, json_array_length(rounds) AS round_count,
  duration_ms, ip, country, region, city, user_agent, flags, created_at,
  (SELECT COUNT(*) FROM games AS same_ip WHERE same_ip.ip = games.ip) AS ip_games`;

export const toAdminGame = (row: Row): AdminGame => {
  const name = String(row.player_name);
  return {
    id: String(row.id),
    name,
    mode: String(row.mode),
    score: Number(row.score),
    correct: Number(row.correct),
    roundCount: Number(row.round_count),
    durationMs: numberOrNull(row.duration_ms),
    ip: textOrNull(row.ip),
    ipGames: Number(row.ip_games),
    country: textOrNull(row.country),
    region: textOrNull(row.region),
    city: textOrNull(row.city),
    userAgent: textOrNull(row.user_agent),
    flags: parseJson<string[]>(row.flags) ?? [],
    offensive: isOffensiveName(name),
    createdAt: String(row.created_at),
  };
};
