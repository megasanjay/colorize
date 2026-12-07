/** What the client sends for one round: the circle picked and when */
export interface RoundPick {
  /** Index of the circle picked; null when time ran out */
  pick: number | null;
  /** Milliseconds from the round appearing to the pick */
  ms: number;
}

export interface ReplayedRound extends RoundPick {
  result: RoundResult;
  score: number;
}

const invalid = (statusMessage: string) =>
  createError({ statusCode: 400, statusMessage });

/**
 * Replay a game from its seed: draw each round as the client did, then judge
 * the picks and score them. The client's own results are never trusted.
 */
export const replayGame = (
  mode: GameMode,
  seed: string,
  picks: RoundPick[],
): ReplayedRound[] => {
  let correct = 0;
  return picks.map(({ pick, ms }, i) => {
    const round = i + 1;
    const config =
      mode === "standard"
        ? DIFFICULTIES[difficultyForRound(round)]
        : endlessConfig(correct);
    const cellCount = config.size ** 2;

    if (pick !== null && pick >= cellCount) {
      throw invalid(`Invalid pick in round ${round}`);
    }
    if (ms > config.timeLimitMs) {
      throw invalid(`Invalid time in round ${round}`);
    }

    const oddIndex = pickOddIndex(roundRandom(seed, round), cellCount);
    const result: RoundResult =
      pick === null ? "timeout" : pick === oddIndex ? "correct" : "wrong";

    if (result === "correct" && ms < MIN_PICK_MS) {
      throw invalid(`Round ${round} was picked too quickly`);
    }
    if (result === "correct") correct++;

    return {
      pick,
      ms: result === "timeout" ? config.timeLimitMs : ms,
      result,
      score:
        result === "correct"
          ? scoreForRound(config, percentLeftAfter(config, ms))
          : 0,
    };
  });
};

/** The least time these rounds can take to play, countdown included */
export const playTimeMs = (rounds: Pick<RoundPick, "ms">[]) =>
  rounds.reduce((total, r) => total + r.ms, COUNTDOWN_FROM * COUNTDOWN_STEP_MS);
