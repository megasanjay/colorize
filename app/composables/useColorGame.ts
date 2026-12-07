const randomInt = (max: number) => {
  return Math.floor(Math.random() * max);
};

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
      finishRound("timeout");
      return;
    }
    frame = requestAnimationFrame(tick);
  };

  const newRound = () => {
    const { base, odd } = colorPair(config.value.colorDelta);
    baseColor.value = base;
    changedColor.value = odd;
    oddIndex.value = randomInt(cellCount.value);

    timeLeft.value = 1;
    roundStartedAt = performance.now();
    stopTimers();
    frame = requestAnimationFrame(tick);
  };

  const finishRound = (result: RoundResult) => {
    stopTimers();
    const percentLeft = Math.floor(timeLeft.value * 100);
    rounds.value.push({
      round: round.value,
      result,
      score:
        result === "correct" ? scoreForRound(config.value, percentLeft) : 0,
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

  const pick = (index: number) => {
    if (status.value !== "playing") return;
    finishRound(index === oddIndex.value ? "correct" : "wrong");
  };

  /**
   * Get the game's id from the server, which notes when it started so the
   * score can be checked later. Runs during the countdown. Offline, a local id
   * still lets the game be played and saved to history, but not submitted.
   */
  const fetchGameId = async () => {
    const localId = crypto.randomUUID();
    gameId.value = localId;
    try {
      const { id } = await $fetch("/api/games/start", { method: "POST" });
      // Ignore a late answer if another game has started since
      if (gameId.value === localId) gameId.value = id;
    } catch {
      // Keep the local id
    }
  };

  const start = () => {
    stopTimers();
    void fetchGameId();
    rounds.value = [];
    round.value = 1;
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
    quit,
  };
};
