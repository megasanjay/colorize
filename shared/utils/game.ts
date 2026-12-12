export const ROUNDS_PER_LEVEL = 5;

export type Difficulty = "easy" | "medium" | "hard";

export const LEVELS: Difficulty[] = ["easy", "medium", "hard"];

export const TOTAL_ROUNDS = ROUNDS_PER_LEVEL * LEVELS.length;

export type RoundResult = "correct" | "wrong" | "timeout";

export const GAME_MODES = ["standard", "endless"] as const;

export type GameMode = (typeof GAME_MODES)[number];

/** Everything that sets how hard one round is and what it is worth */
export interface RoundConfig {
  /** Grid is size x size */
  size: number;
  /**
   * Perceptual difference between the odd circle and the rest, as an OKLab
   * lightness delta (≈ ΔE / 100). Same value every round, whatever the hue.
   */
  colorDelta: number;
  /** Time allowed for a round, in milliseconds */
  timeLimitMs: number;
  /** Points scale for the round; see scoreForRound */
  multiplier: number;
}

export interface DifficultyConfig extends RoundConfig {
  label: string;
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
 * Endless mode: lives before the run ends. A wrong pick or a timeout costs one.
 */
export const ENDLESS_LIVES = 3;

/** Longest endless run the server accepts; far beyond what anyone can reach */
export const ENDLESS_MAX_ROUNDS = 500;

/** The color difference stops shrinking here (ΔE 1, about the limit of sight) */
export const ENDLESS_MIN_DELTA = 0.01;

/**
 * Endless mode's round after `step` correct picks. Misses do not make it
 * easier or harder. Starts like Easy, matches Hard's colors around step 15,
 * and reaches the smallest difference around step 35.
 */
export const endlessConfig = (step: number): RoundConfig => ({
  size: step < 5 ? 3 : step < 12 ? 4 : step < 25 ? 5 : 6,
  colorDelta: Math.max(ENDLESS_MIN_DELTA, 0.09 * 0.94 ** step),
  timeLimitMs: Math.max(2500, 5000 - 100 * step),
  multiplier: 100 + 20 * step,
});

/**
 * The config of each round of a game, given every round's result. In endless
 * mode a round depends on how many picks before it were correct.
 */
export const roundConfigs = (
  mode: GameMode,
  rounds: Pick<RoundInfo, "result">[],
): RoundConfig[] => {
  let correct = 0;
  return rounds.map((r, i) => {
    const config =
      mode === "standard"
        ? DIFFICULTIES[difficultyForRound(i + 1)]
        : endlessConfig(correct);
    if (r.result === "correct") correct++;
    return config;
  });
};

/** Lives left in an endless run after these rounds */
export const livesLeft = (rounds: Pick<RoundInfo, "result">[]) =>
  ENDLESS_LIVES - rounds.filter((r) => r.result !== "correct").length;

/** True if these rounds are exactly one whole game: no more, no fewer */
export const isCompleteGame = (
  mode: GameMode,
  rounds: Pick<RoundInfo, "result">[],
) => {
  if (mode === "standard") return rounds.length === TOTAL_ROUNDS;
  // The run ends on the miss that takes the last life
  return (
    rounds.length <= ENDLESS_MAX_ROUNDS &&
    livesLeft(rounds) === 0 &&
    rounds.at(-1)?.result !== "correct"
  );
};

/**
 * Points for a correct pick: half for being right, half for speed.
 * `percentLeft` is the whole percent (0-100) of time remaining.
 *
 * Easy 5,000-10,000 · Medium 10,000-20,000 · Hard 15,000-30,000.
 * Endless starts at Easy's and grows by 1,000-2,000 per correct pick.
 */
export const scoreForRound = (config: RoundConfig, percentLeft: number) =>
  config.multiplier * (50 + Math.floor(percentLeft / 2));

/** Whole percent (0-100) of a round's time left after a pick `ms` into it */
export const percentLeftAfter = (config: RoundConfig, ms: number) =>
  Math.max(0, Math.floor((1 - ms / config.timeLimitMs) * 100));

/**
 * Correct picks faster than this are not human: the grid has to be seen
 * before the odd circle can be found. Well under real reaction times.
 */
export const MIN_PICK_MS = 100;

/** A round's own random numbers, so any round can be replayed from the seed */
export const roundRandom = (seed: string, round: number) =>
  seededRandom(`${seed}:${round}`);

/** Where the odd circle is: always the round's first random number */
export const pickOddIndex = (random: Random, cellCount: number) =>
  Math.floor(random() * cellCount);

export const MAX_TOTAL_SCORE = LEVELS.reduce(
  (sum, level) =>
    sum + ROUNDS_PER_LEVEL * scoreForRound(DIFFICULTIES[level], 100),
  0,
);

/**
 * How a circle was picked with a pointer. Positions are whole numbers:
 * x and y in thousandths of the grid's width and height, from its top left;
 * cx and cy in thousandths of the picked circle's radius, from its center.
 */
export interface PointerTap {
  type: "mouse" | "touch" | "pen";
  x: number;
  y: number;
  cx: number;
  cy: number;
  /** Milliseconds from press to release; null until the release arrives */
  hold: number | null;
  /** Contact size in CSS pixels and pressure (0-1), as the browser reports them */
  width: number;
  height: number;
  pressure: number;
}

/** Pointer samples a round can hold: one per frame of the longest round at TRAIL_INTERVAL_MS */
export const TRAIL_INTERVAL_MS = 33;
export const MAX_TRAIL_SAMPLES_PER_ROUND = 160;
/** Pointer samples a whole game can hold; later rounds go unrecorded */
export const MAX_TRAIL_SAMPLES_PER_GAME = 9000;

/** Arrow keys; a recorded key press names its key by its place here */
export const ARROW_KEYS = [
  "ArrowUp",
  "ArrowRight",
  "ArrowDown",
  "ArrowLeft",
] as const;
/** Arrow presses a round can hold, far more than anyone needs; the rest go unrecorded */
export const MAX_KEYS_PER_ROUND = 100;

export interface RoundInfo {
  round: number;
  result: RoundResult;
  score: number;
  /** Index of the circle picked; null on a timeout. Missing in older saved games */
  pick?: number | null;
  /** Milliseconds from the round appearing to the pick. Missing in older saved games */
  ms?: number;
  /** The pick's pointer details; null for a keyboard pick or a timeout */
  tap?: PointerTap | null;
  /**
   * The pick came from the keyboard, so it has no `tap`. Kept in history only
   * while the game can be submitted.
   */
  keyboard?: boolean;
  /**
   * Arrow key presses during the round, flattened [ms, key, ms, key, ...],
   * where key is an index into ARROW_KEYS. Keys repeating while held are left
   * out. Missing when there were none. Kept in history as long as `keyboard`.
   */
  keys?: number[];
  /**
   * Pointer positions during the round, flattened [ms, x, y, ms, x, y, ...]
   * in the same units as PointerTap's x and y. Missing when the game's
   * recording budget ran out. Kept in history only while the game can be submitted.
   */
  trail?: number[];
  baseColor: string;
  changedColor: string;
}

/** A started game's score must be sent within this many hours */
export const SESSION_MAX_AGE_HOURS = 24;

export interface GameRecord {
  id: string;
  mode: GameMode;
  totalScore: number;
  correct: number;
  rounds: RoundInfo[];
  playedAt: string;
  /**
   * The server issued this game's id, and its rounds still have their pointer
   * data. Missing in older saved games.
   */
  submittable?: boolean;
  /** Set once the score is on the server, with the rank it got at the time */
  submitted?: { rank: number };
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  correct: number;
  createdAt: string;
}

/** Emoji grid summary: one line per level, or per 10 rounds in endless mode */
export const summarizeRounds = (
  rounds: Pick<RoundInfo, "result">[],
  perLine = ROUNDS_PER_LEVEL,
) => {
  const lines: string[] = [];
  for (let i = 0; i < rounds.length; i += perLine) {
    lines.push(
      rounds
        .slice(i, i + perLine)
        .map((r) =>
          r.result === "correct" ? "🟢" : r.result === "timeout" ? "⌛" : "❌",
        )
        .join(""),
    );
  }
  return lines.join("\n");
};

/** The "3, 2, 1" before the first round */
export const COUNTDOWN_FROM = 3;
export const COUNTDOWN_STEP_MS = 650;
