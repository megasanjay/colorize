/** Sends saved games to the leaderboard under the player's name. */
export const useScoreSubmission = () => {
  const toast = useToast();
  const playerName = usePlayerName();
  const { markSubmitted } = useGameHistory();
  /** Ids of the games being sent, shared by every page */
  const pending = useState<string[]>("submitting-games", () => []);

  const nameError = computed(() =>
    isOffensiveName(playerName.value.trim())
      ? OFFENSIVE_NAME_MESSAGE
      : undefined,
  );
  const hasValidName = computed(
    () => !!playerName.value.trim() && !nameError.value,
  );

  const isSubmitting = (id: string) => pending.value.includes(id);

  const submit = async (game: GameRecord) => {
    if (!hasValidName.value || !canSubmit(game) || isSubmitting(game.id)) {
      return;
    }
    pending.value = [...pending.value, game.id];
    try {
      const { rank } = await $fetch("/api/scores", {
        method: "POST",
        body: {
          id: game.id,
          mode: game.mode,
          name: playerName.value.trim(),
          rounds: game.rounds.map((r) => ({
            pick: r.pick ?? null,
            ms: r.ms ?? 0,
            tap: r.tap ?? null,
            keyboard: r.keyboard,
            keys: r.keys,
            trail: r.trail,
          })),
          device: getDeviceInfo(),
        },
      });
      markSubmitted(game.id, rank);
      toast.add({
        title: `You're #${rank} on the ${game.mode === "endless" ? "endless " : ""}leaderboard!`,
        icon: "i-lucide-trophy",
        color: "success",
      });
    } catch (error) {
      toast.add({
        title: "Could not submit your score",
        description: (error as { statusMessage?: string }).statusMessage,
        icon: "i-lucide-circle-alert",
        color: "error",
      });
    } finally {
      pending.value = pending.value.filter((id) => id !== game.id);
    }
  };

  return { playerName, nameError, hasValidName, isSubmitting, submit };
};
