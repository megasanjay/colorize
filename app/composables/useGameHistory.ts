import { useLocalStorage } from "@vueuse/core";

// initOnMounted keeps server and client renders identical (no hydration mismatch);
// the stored value is applied right after mount.
const storageOptions = { initOnMounted: true } as const;

/** Games played on this device, newest first. */
export const useGameHistory = () => {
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
    games.value = [game, ...games.value.filter((g) => g.id !== game.id)].slice(
      0,
      200,
    );
  };

  const clear = () => {
    games.value = [];
  };

  return { games, bestScores, record, clear };
};

export const usePlayerName = () => {
  return useLocalStorage("colorize:player-name", "", storageOptions);
};

/** True while a round is in progress; hides navigation chrome on mobile. */
export const useGameActive = () => {
  return useState("game-active", () => false);
};
