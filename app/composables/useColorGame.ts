const vibrate = (pattern: number | number[]) => {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate(pattern);
  }
};

export type GameStatus = "idle" | "countdown" | "playing" | "over";

export const useColorGame = (mode: Ref<GameMode>) => {
  const status = ref<GameStatus>("idle");
  const countdown = ref(COUNTDOWN_FROM);
  const round = ref(1);
  const rounds = ref<RoundInfo[]>([]);
  const gameId = ref("");
  /** The server issued the id and seed, so the score can be submitted */
  const submittable = ref(false);
  /** Every round's colors and odd circle come from this, so the server can replay them */
  const seed = ref("");

  const baseColor = ref("#000000");
  const changedColor = ref("#ffffff");
  const oddIndex = ref(-1);
  /** Fraction of the round's time remaining, 1 → 0 */
  const timeLeft = ref(1);
  /** Most recent round outcome, for feedback animations */
  const lastResult = ref<{ result: RoundResult; id: number } | null>(null);

  const totalScore = computed(() =>
    rounds.value.reduce((sum, r) => sum + r.score, 0),
  );
  const correctCount = computed(
    () => rounds.value.filter((r) => r.result === "correct").length,
  );
  /** Endless mode only */
  const lives = computed(() => livesLeft(rounds.value));

  /** Standard mode's level; in endless mode, unused */
  const difficulty = computed(() => difficultyForRound(round.value));
  const config = computed<RoundConfig>(() =>
    mode.value === "standard"
      ? DIFFICULTIES[difficulty.value]
      : endlessConfig(correctCount.value),
  );
  const cellCount = computed(() => config.value.size ** 2);

  let frame: number | undefined;
  let countdownTimer: ReturnType<typeof setInterval> | undefined;
  let roundStartedAt = 0;
  /** This round's pointer samples; undefined when the game's budget ran out */
  let trail: number[] | undefined;
  /** This round's arrow key presses */
  let keys: number[] = [];
  let trailSamplesLeft = MAX_TRAIL_SAMPLES_PER_GAME;

  const stopTimers = () => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    if (countdownTimer !== undefined) clearInterval(countdownTimer);
    frame = undefined;
    countdownTimer = undefined;
  };

  const tick = (now: number) => {
    const elapsed = now - roundStartedAt;
    timeLeft.value = Math.max(0, 1 - elapsed / config.value.timeLimitMs);
    if (timeLeft.value <= 0) {
      finishRound(null);
      return;
    }
    frame = requestAnimationFrame(tick);
  };

  const newRound = () => {
    const random = roundRandom(seed.value, round.value);
    oddIndex.value = pickOddIndex(random, cellCount.value);
    const { base, odd } = colorPair(config.value.colorDelta, random);
    baseColor.value = base;
    changedColor.value = odd;

    // Record a round whole or not at all, so the server can tell "no movement" from "not recorded"
    trail = trailSamplesLeft >= MAX_TRAIL_SAMPLES_PER_ROUND ? [] : undefined;

    keys = [];

    timeLeft.value = 1;
    roundStartedAt = performance.now();
    stopTimers();
    frame = requestAnimationFrame(tick);
  };

  /**
   * `pick` is the circle picked, or null when time ran out; `tap` is how it
   * was picked, or null from the keyboard
   */
  const finishRound = (pick: number | null, tap: PointerTap | null = null) => {
    stopTimers();
    const { timeLimitMs } = config.value;
    // Whole milliseconds, the same number the server scores from
    const ms = Math.min(
      timeLimitMs,
      Math.round(performance.now() - roundStartedAt),
    );
    const result: RoundResult =
      pick === null ? "timeout" : pick === oddIndex.value ? "correct" : "wrong";
    rounds.value.push({
      round: round.value,
      result,
      score:
        result === "correct"
          ? scoreForRound(config.value, percentLeftAfter(config.value, ms))
          : 0,
      pick,
      ms: pick === null ? timeLimitMs : ms,
      tap,
      // Say so outright: a forged request would have no pointer data either
      keyboard: pick !== null && !tap ? true : undefined,
      keys: keys.length ? keys : undefined,
      trail,
      baseColor: baseColor.value,
      changedColor: changedColor.value,
    });
    lastResult.value = { result, id: round.value };
    vibrate(result === "correct" ? 12 : [40, 30, 40]);

    if (isCompleteGame(mode.value, rounds.value)) {
      status.value = "over";
      return;
    }
    round.value++;
    newRound();
  };

  const pick = (index: number, tap: PointerTap | null = null) => {
    if (status.value !== "playing") return;
    finishRound(index, tap);
  };

  /** Note where the pointer is, in thousandths of the grid; throttled */
  const recordMove = (x: number, y: number) => {
    if (status.value !== "playing" || !trail) return;
    const t = Math.round(performance.now() - roundStartedAt);
    const lastT = trail.at(-3);
    if (lastT !== undefined && t - lastT < TRAIL_INTERVAL_MS) return;
    if (trail.length / 3 >= MAX_TRAIL_SAMPLES_PER_ROUND) return;
    trail.push(t, x, y);
    trailSamplesLeft--;
  };

  /** Note an arrow key press; `key` is an index into ARROW_KEYS */
  const recordKey = (key: number) => {
    if (status.value !== "playing") return;
    if (keys.length / 2 >= MAX_KEYS_PER_ROUND) return;
    // Capped like a pick's time, so a press never comes after the round's end
    const t = Math.min(
      config.value.timeLimitMs,
      Math.round(performance.now() - roundStartedAt),
    );
    keys.push(t, key);
  };

  /** The pointer that picked in `roundNumber` was released after `hold` ms */
  const setHold = (roundNumber: number, hold: number) => {
    const tap = rounds.value.find((r) => r.round === roundNumber)?.tap;
    if (tap && tap.hold === null) tap.hold = hold;
  };

  /**
   * Get the game's id and seed from the server, which notes when it started
   * so the score can be checked later. Runs during the countdown. Offline, or
   * if the answer comes after the first round, a local id and seed still let
   * the game be played and saved to history, but not submitted.
   */
  const fetchGame = async () => {
    const localId = crypto.randomUUID();
    gameId.value = localId;
    submittable.value = false;
    seed.value = crypto.randomUUID();
    try {
      const game = await $fetch("/api/games/start", { method: "POST" });
      // The seed can't change once rounds are drawn, or for another game
      if (gameId.value === localId && status.value === "countdown") {
        gameId.value = game.id;
        seed.value = game.seed;
        submittable.value = true;
      }
    } catch {
      // Keep the local id and seed
    }
  };

  const start = () => {
    stopTimers();
    void fetchGame();
    rounds.value = [];
    round.value = 1;
    trailSamplesLeft = MAX_TRAIL_SAMPLES_PER_GAME;
    lastResult.value = null;
    countdown.value = COUNTDOWN_FROM;
    status.value = "countdown";

    countdownTimer = setInterval(() => {
      countdown.value--;
      if (countdown.value <= 0) {
        stopTimers();
        status.value = "playing";
        newRound();
      }
    }, COUNTDOWN_STEP_MS);
  };

  const quit = () => {
    stopTimers();
    status.value = "idle";
  };

  onBeforeUnmount(stopTimers);

  return {
    status,
    countdown,
    round,
    rounds,
    gameId,
    submittable,
    difficulty,
    config,
    lives,
    cellCount,
    baseColor,
    changedColor,
    oddIndex,
    timeLeft,
    lastResult,
    totalScore,
    correctCount,
    start,
    pick,
    recordMove,
    recordKey,
    setHold,
    quit,
  };
};
