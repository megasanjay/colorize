import { createGlobalState, useLocalStorage } from "@vueuse/core";

// initOnMounted keeps server and client renders identical (no hydration mismatch);
// the stored value is applied right after mount.
const storageOptions = { initOnMounted: true } as const;

const MAX_GAMES = 200;

/**
 * Submitting needs the pointer data, which is far bigger than the rest of a
 * game. Only this many of the newest games keep it, to fit in localStorage.
 */
const MAX_SUBMITTABLE_GAMES = 20;

const withoutInput = (game: GameRecord): GameRecord => ({
  ...game,
  submittable: false,
  rounds: game.rounds.map(
    ({
      tap: _tap,
      keyboard: _keyboard,
      keys: _keys,
      trail: _trail,
      ...round
    }) => round,
  ),
});

/** True if this game's score can still be sent to the leaderboard */
export const canSubmit = (game: GameRecord) =>
  !!game.submittable &&
  !game.submitted &&
  Date.now() - Date.parse(game.playedAt) < SESSION_MAX_AGE_HOURS * 3_600_000;

/**
 * Games played on this device, newest first. Global, so a submission that
 * finishes after the player has left the page is still saved.
 */
export const useGameHistory = createGlobalState(() => {
  const games = useLocalStorage<GameRecord[]>(
    "colorize:games",
    [],
    storageOptions,
  );

  const bestScores = computed(() => {
    const best: Record<GameMode, number> = { standard: 0, endless: 0 };
    for (const g of games.value) {
      best[g.mode] = Math.max(best[g.mode], g.totalScore);
    }
    return best;
  });

  const record = (game: GameRecord) => {
    games.value = [game, ...games.value.filter((g) => g.id !== game.id)]
      .slice(0, MAX_GAMES)
      .map((g, i) =>
        g.submittable && (i >= MAX_SUBMITTABLE_GAMES || !canSubmit(g))
          ? withoutInput(g)
          : g,
      );
  };

  const markSubmitted = (id: string, rank: number) => {
    games.value = games.value.map((g) =>
      g.id === id ? { ...withoutInput(g), submitted: { rank } } : g,
    );
  };

  const clear = () => {
    games.value = [];
  };

  return { games, bestScores, record, markSubmitted, clear };
});

export const usePlayerName = () => {
  return useLocalStorage("colorize:player-name", "", storageOptions);
};

/** Whether finished games go to the leaderboard without asking */
export const useAutoSubmit = () => {
  return useLocalStorage("colorize:auto-submit", false, storageOptions);
};

/** True while a round is in progress; hides navigation chrome on mobile. */
export const useGameActive = () => {
  return useState("game-active", () => false);
};
