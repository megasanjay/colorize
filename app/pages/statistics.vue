<script setup lang="ts">
usePageSeo({
  title: "Statistics",
  description: "Your Colorize history: best score, accuracy and recent games.",
});

const { games: allGames, bestScores, clear } = useGameHistory();

const { playerName, nameError, hasValidName, isSubmitting, submit } =
  useScoreSubmission();
const autoSubmit = useAutoSubmit();

const mode = ref<GameMode>("standard");
const modeTabs = [
  { label: "Standard", value: "standard", icon: "i-lucide-layers" },
  { label: "Endless", value: "endless", icon: "i-lucide-infinity" },
];

const games = computed(() =>
  allGames.value.filter((g) => g.mode === mode.value),
);
const bestScore = computed(() => bestScores.value[mode.value]);

const allRounds = computed(() => games.value.flatMap((g) => g.rounds));

const stats = computed(() => {
  const list = games.value;
  const rounds = allRounds.value;
  const correct = rounds.filter((r) => r.result === "correct").length;
  return [
    {
      label: "Games",
      value: list.length.toLocaleString(),
    },
    {
      label: "Best score",
      featured: true,
      value: list.length ? bestScore.value.toLocaleString() : "–",
    },
    {
      label: "Average",
      value: list.length
        ? Math.round(
            list.reduce((s, g) => s + g.totalScore, 0) / list.length,
          ).toLocaleString()
        : "–",
    },
    {
      label: "Accuracy",
      value: rounds.length
        ? `${Math.round((correct / rounds.length) * 100)}%`
        : "–",
    },
  ];
});

// Last 20 games, oldest → newest, scaled to the best among them
const trend = computed(() => {
  const recent = games.value.slice(0, 20).reverse();
  const max = Math.max(1, ...recent.map((g) => g.totalScore));
  return recent.map((g) => ({
    id: g.id,
    score: g.totalScore,
    height: Math.max(4, (g.totalScore / max) * 100),
    isBest: g.totalScore === bestScore.value,
  }));
});

const levelColor = {
  easy: "success",
  medium: "warning",
  hard: "error",
} as const;

// Standard mode only: endless rounds have no fixed level
const byDifficulty = computed(() =>
  LEVELS.map((key) => {
    const rounds = allRounds.value.filter(
      (r) => difficultyForRound(r.round) === key,
    );
    const correct = rounds.filter((r) => r.result === "correct").length;
    return {
      key,
      label: DIFFICULTIES[key].label,
      percent: rounds.length ? Math.round((correct / rounds.length) * 100) : 0,
      total: rounds.length,
    };
  }),
);

const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

const confirmClear = ref(false);
</script>

<template>
  <UContainer class="max-w-2xl py-8">
    <div class="mb-8 flex items-end justify-between gap-4">
      <div>
        <h1 class="text-3xl font-black tracking-tight text-highlighted">
          Statistics
        </h1>
        <p class="mt-1 text-muted">Your games on this device.</p>
      </div>
      <UButton
        v-if="allGames.length"
        icon="i-lucide-trash-2"
        color="neutral"
        variant="ghost"
        @click="confirmClear = true"
      >
        Clear
      </UButton>
    </div>

    <UTabs
      v-if="allGames.length"
      v-model="mode"
      :items="modeTabs"
      :content="false"
      class="mb-6"
    />

    <UEmpty
      v-if="!games.length"
      icon="i-lucide-chart-column"
      :title="allGames.length ? 'No games in this mode yet' : 'No games yet'"
      description="Play a game and your stats will show up here."
      :actions="[
        {
          label: 'Play',
          to: { path: '/play', query: mode === 'endless' ? { mode } : {} },
        },
      ]"
    />

    <div v-else class="flex animate-rise flex-col gap-4">
      <!-- 1fr, not grid-cols-4's minmax(0, 1fr): a long score widens its tile -->
      <div
        class="grid grid-cols-[repeat(2,1fr)] gap-3 sm:grid-cols-[repeat(4,1fr)]"
      >
        <div
          v-for="stat in stats"
          :key="stat.label"
          class="rounded-2xl border p-4"
          :class="
            stat.featured
              ? 'border-primary/40 bg-primary/5'
              : 'border-default bg-elevated/40'
          "
        >
          <p
            class="font-bold tabular-nums"
            :class="
              stat.featured ? 'text-brand text-3xl' : 'text-xl text-highlighted'
            "
          >
            {{ stat.value }}
          </p>
          <p class="text-xs text-muted">{{ stat.label }}</p>
        </div>
      </div>

      <div class="rounded-2xl border border-default bg-elevated/40 p-5">
        <h2 class="font-semibold text-highlighted">Recent scores</h2>
        <div
          class="mt-4 flex h-32 items-end gap-1"
          role="img"
          :aria-label="`Scores of your last ${trend.length} games`"
        >
          <div
            v-for="bar in trend"
            :key="bar.id"
            class="max-w-8 flex-1 rounded-t-md transition-all"
            :class="bar.isBest ? 'bg-brand' : 'bg-primary/40'"
            :style="{ height: `${bar.height}%` }"
            :title="bar.score.toLocaleString()"
          />
        </div>
      </div>

      <div
        v-if="mode === 'standard'"
        class="rounded-2xl border border-default bg-elevated/40 p-5"
      >
        <h2 class="mb-4 font-semibold text-highlighted">Accuracy by level</h2>
        <div class="flex flex-col gap-4">
          <div v-for="d in byDifficulty" :key="d.key">
            <div class="mb-1.5 flex justify-between text-sm">
              <span class="font-medium">{{ d.label }}</span>
              <span class="text-muted tabular-nums">
                {{ d.percent }}% · {{ d.total }} rounds
              </span>
            </div>
            <UProgress :model-value="d.percent" :color="levelColor[d.key]" />
          </div>
        </div>
      </div>

      <div class="rounded-2xl border border-default bg-elevated/40 p-5">
        <h2 class="font-semibold text-highlighted">Leaderboard</h2>
        <p class="mt-1 mb-4 text-sm text-muted">
          Submit a recent game from the list below within
          {{ SESSION_MAX_AGE_HOURS }} hours of playing it.
        </p>
        <PlayerNameField v-model="playerName" :error="nameError" />
        <USwitch
          v-model="autoSubmit"
          label="Submit my scores automatically"
          description="Applies to games you finish from now on."
          class="mt-4"
        />
      </div>

      <div class="rounded-2xl border border-default bg-elevated/40 p-5">
        <h2 class="font-semibold text-highlighted">Recent games</h2>
        <ul class="mt-2 divide-y divide-default">
          <li
            v-for="game in games.slice(0, 20)"
            :key="game.id"
            class="flex items-center gap-3 py-3"
          >
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm">
                {{ dateFormat.format(new Date(game.playedAt)) }}
              </p>
              <p class="text-xs text-muted">
                {{ game.correct
                }}{{ mode === "standard" ? `/${TOTAL_ROUNDS}` : "" }} correct
                <template v-if="game.submitted"> · Submitted</template>
              </p>
            </div>
            <UButton
              v-if="canSubmit(game)"
              size="xs"
              variant="subtle"
              :loading="isSubmitting(game.id)"
              :disabled="!hasValidName"
              :title="hasValidName ? undefined : 'Enter your name first'"
              @click="submit(game)"
            >
              Submit
            </UButton>
            <UIcon
              v-if="game.totalScore === bestScore"
              name="i-lucide-crown"
              class="size-4 text-warning"
            />
            <span class="font-mono font-semibold tabular-nums">
              {{ game.totalScore.toLocaleString() }}
            </span>
          </li>
        </ul>
      </div>
    </div>

    <UModal
      v-model:open="confirmClear"
      title="Clear your statistics?"
      description="This removes every game saved on this device. Leaderboard scores are not affected."
    >
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            @click="confirmClear = false"
          >
            Cancel
          </UButton>
          <UButton
            color="error"
            @click="
              clear();
              confirmClear = false;
            "
          >
            Clear
          </UButton>
        </div>
      </template>
    </UModal>
  </UContainer>
</template>
