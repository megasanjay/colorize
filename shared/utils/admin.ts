/** Flag set when an admin hides a game from the leaderboard by hand */
export const ADMIN_HIDDEN_FLAG = "hidden-by-admin";

export const ADMIN_PAGE_SIZE = 50;

/** Most games one admin action can change at once */
export const ADMIN_MAX_BATCH = 500;

export interface AdminOverview {
  totals: {
    games: number;
    flagged: number;
    games24h: number;
    games7d: number;
    /** Games started in the last 24 hours, submitted or not */
    started24h: number;
    players: number;
    ips: number;
  };
  modes: {
    mode: string;
    games: number;
    flagged: number;
    /** Over games on the leaderboard only */
    topScore: number | null;
    avgScore: number | null;
  }[];
  flags: { flag: string; games: number }[];
  /** The last 14 days, oldest first, UTC */
  days: { day: string; games: number; flagged: number }[];
  ips: {
    ip: string;
    games: number;
    flagged: number;
    names: number;
    topScore: number;
    lastSeen: string;
    country: string | null;
  }[];
  countries: { country: string | null; games: number }[];
}

export interface AdminGame {
  id: string;
  name: string;
  mode: string;
  score: number;
  correct: number;
  roundCount: number;
  /** From the start request to the score arriving; null for older games */
  durationMs: number | null;
  ip: string | null;
  /** Games saved from the same IP, this one included */
  ipGames: number;
  country: string | null;
  region: string | null;
  city: string | null;
  userAgent: string | null;
  flags: string[];
  /** The name would be censored on the leaderboard */
  offensive: boolean;
  createdAt: string;
}

export interface AdminGamesPage {
  games: AdminGame[];
  total: number;
}

export interface AdminGameDetail extends AdminGame {
  acceptLanguage: string | null;
  device: Record<string, unknown> | null;
  rounds: Pick<RoundInfo, "result" | "score" | "pick" | "ms">[];
  /** How each round was picked; null for games saved before it was recorded */
  input: Pick<RoundInfo, "tap" | "keyboard" | "keys" | "trail">[] | null;
}

/** What each flag reason means, for the admin page */
export const FLAG_DESCRIPTIONS: Record<string, string> = {
  "no-pointer": "No pick says whether it came from a pointer or the keyboard",
  "tap-outside-circle": "A pick landed outside the circle it picked",
  "centered-taps": "Most taps hit the exact center of the circle",
  "instant-release": "Most presses were released almost instantly",
  "teleporting-pointer": "The mouse jumped between circles without moving",
  "straight-paths": "The mouse moved in near-perfect straight lines",
  "impossible-keys":
    "Keys were pressed faster than a person can, or out of order",
  "steady-keys": "Key presses were timed too evenly for a person",
  [ADMIN_HIDDEN_FLAG]: "Hidden by hand on the admin page",
};
