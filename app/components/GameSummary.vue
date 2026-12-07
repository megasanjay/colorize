<script setup lang="ts">
const props = defineProps<{
  mode: GameMode;
  gameId: string;
  rounds: RoundInfo[];
  totalScore: number;
  correct: number;
  isNewBest?: boolean;
}>();

defineEmits<{ playAgain: [] }>();

const toast = useToast();
const playerName = usePlayerName();

const submitting = ref(false);
const submitted = ref<{ rank: number } | null>(null);

const nameError = computed(() =>
  isOffensiveName(playerName.value.trim()) ? OFFENSIVE_NAME_MESSAGE : undefined,
);

const submitScore = async () => {
  if (!playerName.value.trim() || nameError.value) return;
  submitting.value = true;
  try {
    const result = await $fetch("/api/scores", {
      method: "POST",
      body: {
        id: props.gameId,
        mode: props.mode,
        name: playerName.value.trim(),
        rounds: props.rounds.map((r) => ({
          pick: r.pick ?? null,
          ms: r.ms ?? 0,
          tap: r.tap ?? null,
          trail: r.trail,
        })),
        device: getDeviceInfo(),
      },
    });
    submitted.value = { rank: result.rank };
    toast.add({
      title: `You're #${result.rank} on the ${props.mode === "endless" ? "endless " : ""}leaderboard!`,
      icon: "i-lucide-trophy",
      color: "success",
    });
  } catch (error) {
    const message = (error as { statusMessage?: string }).statusMessage;
    toast.add({
      title: "Could not submit your score",
      description: message,
      icon: "i-lucide-circle-alert",
      color: "error",
    });
  } finally {
    submitting.value = false;
  }
};

const accuracy = computed(() =>
  Math.round((props.correct / Math.max(1, props.rounds.length)) * 100),
);
const bestStreak = computed(() => {
  let best = 0;
  let current = 0;
  for (const r of props.rounds) {
    current = r.result === "correct" ? current + 1 : 0;
    best = Math.max(best, current);
  }
  return best;
});

/** Smallest color difference picked correctly, as ΔE; endless mode only */
const finestDelta = computed(() => {
  const configs = roundConfigs(props.mode, props.rounds);
  const deltas = props.rounds
    .map((r, i) => (r.result === "correct" ? configs[i]!.colorDelta : Infinity))
    .filter(Number.isFinite);
  return deltas.length ? (Math.min(...deltas) * 100).toFixed(1) : "–";
});

const stats = computed(() =>
  props.mode === "standard"
    ? [
        { label: "Correct", value: `${props.correct}/${TOTAL_ROUNDS}` },
        { label: "Accuracy", value: `${accuracy.value}%` },
        { label: "Best streak", value: bestStreak.value },
      ]
    : [
        { label: "Correct", value: props.correct },
        { label: "Finest ΔE", value: finestDelta.value },
        { label: "Best streak", value: bestStreak.value },
      ],
);

/** Endless runs get one emoji line per this many rounds */
const ENDLESS_ROUNDS_PER_LINE = 10;

const summary = computed(() =>
  props.mode === "standard"
    ? summarizeRounds(props.rounds)
    : summarizeRounds(props.rounds, ENDLESS_ROUNDS_PER_LINE),
);

const shareText = computed(() =>
  [
    props.mode === "standard"
      ? `Colorize · ${props.totalScore.toLocaleString()} pts (${props.correct}/${TOTAL_ROUNDS})`
      : `Colorize Endless · ${props.totalScore.toLocaleString()} pts (${props.correct} correct, ΔE ${finestDelta.value})`,
    summary.value,
    window.location.origin,
  ].join("\n"),
);

const share = async () => {
  // Native share sheet on mobile, clipboard elsewhere
  if (navigator.share) {
    try {
      await navigator.share({ text: shareText.value });
      return;
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(shareText.value);
    toast.add({
      title: "Copied your results",
      icon: "i-lucide-clipboard-check",
      color: "success",
    });
  } catch {
    toast.add({
      title: "Could not copy to the clipboard",
      icon: "i-lucide-circle-alert",
      color: "error",
    });
  }
};

const resultMeta: Record<
  RoundResult,
  { icon: string; class: string; label: string }
> = {
  correct: {
    icon: "i-lucide-circle-check",
    class: "text-success",
    label: "Correct",
  },
  wrong: { icon: "i-lucide-circle-x", class: "text-error", label: "Wrong" },
  timeout: {
    icon: "i-lucide-timer-off",
    class: "text-warning",
    label: "Out of time",
  },
};

const describe = (rounds: RoundInfo[]) => {
  const correct = rounds.filter((r) => r.result === "correct").length;
  const score = rounds.reduce((s, r) => s + r.score, 0);
  return `${correct}/${rounds.length} · ${score.toLocaleString()} pts`;
};

// Standard: one group per level. Endless: one per line of the emoji summary.
const levels = computed(() => {
  if (props.mode === "standard") {
    return LEVELS.map((key) => {
      const rounds = props.rounds.filter(
        (r) => difficultyForRound(r.round) === key,
      );
      return {
        label: DIFFICULTIES[key].label,
        value: key,
        description: describe(rounds),
        rounds,
      };
    });
  }
  const groups = [];
  for (let i = 0; i < props.rounds.length; i += ENDLESS_ROUNDS_PER_LINE) {
    const rounds = props.rounds.slice(i, i + ENDLESS_ROUNDS_PER_LINE);
    groups.push({
      label: `Rounds ${i + 1}–${i + rounds.length}`,
      value: String(i),
      description: describe(rounds),
      rounds,
    });
  }
  return groups;
});
</script>

<template>
  <div class="flex animate-rise flex-col gap-4">
    <!-- Score -->
    <div class="bg-brand rounded-3xl p-px shadow-xl shadow-primary/20">
      <div class="rounded-[calc(1.5rem-1px)] bg-default px-5 py-8 text-center">
        <UBadge
          v-if="isNewBest"
          color="warning"
          variant="subtle"
          icon="i-lucide-crown"
          class="mb-3 animate-pop rounded-full"
        >
          New personal best
        </UBadge>
        <p class="text-xs font-semibold tracking-widest text-muted uppercase">
          Final score
        </p>
        <p class="text-brand mt-1 text-6xl font-black tabular-nums">
          {{ totalScore.toLocaleString() }}
        </p>

        <dl class="mx-auto mt-6 grid max-w-sm grid-cols-3 gap-2">
          <div
            v-for="stat in stats"
            :key="stat.label"
            class="rounded-xl bg-elevated px-2 py-3"
          >
            <dt class="text-[11px] text-muted">{{ stat.label }}</dt>
            <dd class="text-lg font-bold text-highlighted tabular-nums">
              {{ stat.value }}
            </dd>
          </div>
        </dl>

        <pre
          class="mt-6 font-sans text-2xl leading-tight tracking-[0.15em]"
          aria-label="Round results"
          >{{ summary }}</pre>

        <div class="mx-auto mt-6 grid max-w-sm grid-cols-2 gap-3">
          <UButton
            icon="i-lucide-rotate-ccw"
            size="lg"
            block
            class="rounded-full"
            @click="$emit('playAgain')"
          >
            Play again
          </UButton>
          <UButton
            icon="i-lucide-share-2"
            color="neutral"
            variant="outline"
            size="lg"
            block
            class="rounded-full"
            @click="share"
          >
            Share
          </UButton>
        </div>
      </div>
    </div>

    <!-- Leaderboard submit -->
    <div class="rounded-2xl border border-default bg-elevated/40 p-5">
      <h2 class="flex items-center gap-2 font-semibold text-highlighted">
        <UIcon name="i-lucide-trophy" class="size-5 text-primary" />
        Submit to the leaderboard
      </h2>

      <div
        v-if="submitted"
        class="mt-4 flex flex-wrap items-center justify-between gap-3"
      >
        <p>
          You placed
          <span class="font-bold text-highlighted">#{{ submitted.rank }}</span>.
        </p>
        <UButton
          :to="{
            path: '/leaderboard',
            query: mode === 'endless' ? { mode } : {},
          }"
          color="neutral"
          variant="subtle"
          trailing-icon="i-lucide-arrow-right"
        >
          View leaderboard
        </UButton>
      </div>

      <form v-else class="mt-4" @submit.prevent="submitScore">
        <div class="flex flex-col gap-3 sm:flex-row">
          <UInput
            v-model="playerName"
            placeholder="Your name"
            :maxlength="24"
            icon="i-lucide-user"
            size="lg"
            class="flex-1"
            autocomplete="nickname"
            enterkeyhint="send"
            required
            :color="nameError ? 'error' : undefined"
            :highlight="!!nameError"
            :aria-invalid="!!nameError"
            :aria-describedby="nameError ? 'player-name-error' : undefined"
          />
          <UButton
            type="submit"
            size="lg"
            :loading="submitting"
            :disabled="!playerName.trim() || !!nameError"
            icon="i-lucide-send"
            class="justify-center"
          >
            Submit score
          </UButton>
        </div>
        <p
          v-if="nameError"
          id="player-name-error"
          role="alert"
          class="mt-2 text-sm text-error"
        >
          {{ nameError }}
        </p>
      </form>
    </div>

    <!-- Round breakdown -->
    <div class="rounded-2xl border border-default bg-elevated/40 px-5 py-2">
      <UAccordion :items="levels" type="multiple">
        <template #default="{ item }">
          <span class="flex flex-1 items-center justify-between gap-3 pr-2">
            <span class="font-semibold text-highlighted">{{ item.label }}</span>
            <span class="text-sm text-muted tabular-nums">
              {{ item.description }}
            </span>
          </span>
        </template>
        <template #body="{ item }">
          <ul class="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            <li
              v-for="r in item.rounds"
              :key="r.round"
              class="flex items-center gap-3 rounded-lg bg-default px-3 py-2 text-sm"
            >
              <span class="w-6 text-muted tabular-nums">{{ r.round }}</span>
              <span class="flex -space-x-1.5">
                <span
                  class="size-5 rounded-full ring-2 ring-bg"
                  :style="{ backgroundColor: r.baseColor }"
                  :title="r.baseColor"
                />
                <span
                  class="size-5 rounded-full ring-2 ring-bg"
                  :style="{ backgroundColor: r.changedColor }"
                  :title="r.changedColor"
                />
              </span>
              <UIcon
                :name="resultMeta[r.result].icon"
                :class="resultMeta[r.result].class"
                class="size-4"
                :aria-label="resultMeta[r.result].label"
              />
              <span class="ml-auto font-mono tabular-nums">
                {{ r.score.toLocaleString() }}
              </span>
            </li>
          </ul>
        </template>
      </UAccordion>
    </div>
  </div>
</template>
