export const ROUNDS_PER_LEVEL = 5;

export type Difficulty = "easy" | "medium" | "hard";

export const LEVELS: Difficulty[] = ["easy", "medium", "hard"];

export const TOTAL_ROUNDS = ROUNDS_PER_LEVEL * LEVELS.length;

export type RoundResult = "correct" | "wrong" | "timeout";

export interface DifficultyConfig {
  label: string;
  /** Grid is size x size */
  size: number;
  /**
   * Perceptual difference between the odd circle and the rest, as an OKLab
   * lightness delta (≈ ΔE / 100). Same value every round, whatever the hue.
   */
  colorDelta: number;
  /** Time allowed for a round, in milliseconds */
  timeLimitMs: number;
  /** Points scale for the level; see scoreForRound */
  multiplier: number;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyConfig> = {
  easy: {
    label: "Easy",
    size: 3,
    colorDelta: 0.09,
    timeLimitMs: 5000,
    multiplier: 100,
  },
  medium: {
    label: "Medium",
    size: 4,
    colorDelta: 0.06,
    timeLimitMs: 4000,
    multiplier: 200,
  },
  hard: {
    label: "Hard",
    size: 5,
    colorDelta: 0.035,
    timeLimitMs: 3000,
    multiplier: 300,
  },
};

export const difficultyForRound = (round: number): Difficulty =>
  LEVELS[
    Math.min(LEVELS.length - 1, Math.floor((round - 1) / ROUNDS_PER_LEVEL))
  ]!;

/**
 * Points for a correct pick: half for being right, half for speed.
 * `percentLeft` is the whole percent (0-100) of time remaining.
 *
 * Easy 5,000-10,000 · Medium 10,000-20,000 · Hard 15,000-30,000
 */
export const scoreForRound = (round: number, percentLeft: number) =>
  DIFFICULTIES[difficultyForRound(round)].multiplier *
  (50 + Math.floor(percentLeft / 2));

export const minRoundScore = (round: number) => scoreForRound(round, 0);

export const maxRoundScore = (round: number) => scoreForRound(round, 100);

export const MAX_TOTAL_SCORE = Array.from({ length: TOTAL_ROUNDS }, (_, i) =>
  maxRoundScore(i + 1),
).reduce((sum, score) => sum + score, 0);

export interface RoundInfo {
  round: number;
  result: RoundResult;
  score: number;
  baseColor: string;
  changedColor: string;
}

export interface GameRecord {
  id: string;
  mode: "standard";
  totalScore: number;
  correct: number;
  rounds: RoundInfo[];
  playedAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  correct: number;
  createdAt: string;
}

/** Emoji grid summary, one line per level. */
export const summarizeRounds = (rounds: Pick<RoundInfo, "result">[]) => {
  const lines: string[] = [];
  for (let i = 0; i < rounds.length; i += ROUNDS_PER_LEVEL) {
    lines.push(
      rounds
        .slice(i, i + ROUNDS_PER_LEVEL)
        .map((r) =>
          r.result === "correct" ? "🟩" : r.result === "timeout" ? "🟨" : "🟥",
        )
        .join(""),
    );
  }
  return lines.join("\n");
};
