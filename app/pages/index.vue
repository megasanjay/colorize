<script setup lang="ts">
usePageSeo({
  description:
    "A fast color perception game. Spot the circle that's a different shade before the timer runs out, then climb the global leaderboard.",
});

const { data: leaders } = useLazyFetch("/api/leaderboard", {
  server: false,
  default: () => [],
  transform: (rows) => rows.slice(0, 3),
});

const steps = [
  {
    icon: "i-lucide-scan-eye",
    title: "Spot it",
    text: "One circle is a slightly different shade. Tap it.",
  },
  {
    icon: "i-lucide-timer",
    title: "Be quick",
    text: "The faster you tap, the more points you earn.",
  },
  {
    icon: "i-lucide-trending-up",
    title: "Level up",
    text: `Every ${ROUNDS_PER_LEVEL} rounds the grid grows and colors get closer.`,
  },
];

const levels = (Object.keys(DIFFICULTIES) as Difficulty[]).map((key) => ({
  key,
  ...DIFFICULTIES[key],
}));
const levelColor = {
  easy: "success",
  medium: "warning",
  hard: "error",
} as const;
const medal = ["🥇", "🥈", "🥉"];
</script>

<template>
  <div>
    <!-- Hero -->
    <UContainer
      class="grid items-center gap-10 py-10 sm:py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-24"
    >
      <div class="animate-rise text-center lg:text-left">
        <UBadge
          color="primary"
          variant="subtle"
          size="lg"
          class="mb-5 rounded-full"
          icon="i-lucide-sparkles"
        >
          {{ TOTAL_ROUNDS }} rounds · how sharp are your eyes?
        </UBadge>

        <h1
          class="text-brand animate-gradient-move pb-2 text-6xl font-black tracking-tight sm:text-7xl lg:text-8xl"
        >
          Colorize
        </h1>

        <p class="mx-auto mt-4 max-w-md text-lg text-toned sm:text-xl lg:mx-0">
          Find the circle that's a different color before the timer runs out.
          Simple to learn, surprisingly hard to master.
        </p>

        <div
          class="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center lg:justify-start"
        >
          <UButton
            to="/play"
            size="xl"
            trailing-icon="i-lucide-arrow-right"
            class="justify-center rounded-full px-8 shadow-lg shadow-primary/25"
            data-umami-event="play-button"
          >
            Let's play
          </UButton>
          <UButton
            to="/leaderboard"
            size="xl"
            color="neutral"
            variant="outline"
            icon="i-lucide-trophy"
            class="justify-center rounded-full px-8"
          >
            Leaderboard
          </UButton>
        </div>
      </div>

      <div class="flex animate-rise justify-center [animation-delay:120ms]">
        <HeroDemo />
      </div>
    </UContainer>

    <!-- How it works -->
    <UContainer class="pb-12 sm:pb-20">
      <h2 class="mb-6 text-2xl font-bold text-highlighted sm:text-3xl">
        How to play
      </h2>

      <div class="grid gap-4 sm:grid-cols-3">
        <div
          v-for="(step, i) in steps"
          :key="step.title"
          class="flex gap-4 rounded-2xl border border-default bg-elevated/40 p-5 sm:flex-col"
        >
          <div
            class="bg-brand flex size-11 shrink-0 items-center justify-center rounded-xl text-white shadow-md"
          >
            <UIcon :name="step.icon" class="size-6" />
          </div>
          <div>
            <p class="font-semibold text-highlighted">
              <span class="text-muted">{{ i + 1 }}.</span> {{ step.title }}
            </p>
            <p class="mt-1 text-sm text-muted">{{ step.text }}</p>
          </div>
        </div>
      </div>

      <div class="mt-4 grid gap-4 lg:grid-cols-2">
        <!-- Levels -->
        <div class="rounded-2xl border border-default bg-elevated/40 p-5">
          <h3 class="mb-4 font-semibold text-highlighted">Three levels</h3>
          <ul class="space-y-3">
            <li
              v-for="(level, i) in levels"
              :key="level.key"
              class="flex items-center gap-3"
            >
              <UBadge
                :color="levelColor[level.key]"
                variant="subtle"
                class="w-18 justify-center"
              >
                {{ level.label }}
              </UBadge>
              <span class="text-sm text-toned">
                Rounds {{ i * ROUNDS_PER_LEVEL + 1 }}–{{
                  (i + 1) * ROUNDS_PER_LEVEL
                }}
              </span>
              <span class="ml-auto text-sm text-muted tabular-nums">
                {{ level.size }}×{{ level.size }} ·
                {{ level.timeLimitMs / 1000 }}s
              </span>
            </li>
          </ul>
        </div>

        <!-- Top players -->
        <div class="rounded-2xl border border-default bg-elevated/40 p-5">
          <div class="mb-4 flex items-center justify-between">
            <h3 class="font-semibold text-highlighted">Top players</h3>
            <UButton
              to="/leaderboard"
              variant="link"
              size="sm"
              trailing-icon="i-lucide-arrow-right"
              class="px-0"
            >
              See all
            </UButton>
          </div>
          <ul v-if="leaders.length" class="space-y-3">
            <li
              v-for="entry in leaders"
              :key="entry.rank"
              class="flex items-center gap-3"
            >
              <span class="text-xl">{{ medal[entry.rank - 1] }}</span>
              <span class="truncate font-medium text-highlighted">
                {{ entry.name }}
              </span>
              <span class="ml-auto font-mono text-sm tabular-nums">
                {{ entry.score.toLocaleString() }}
              </span>
            </li>
          </ul>
          <p v-else class="text-sm text-muted">
            No scores yet. Claim the top spot!
          </p>
        </div>
      </div>

      <p class="mt-4 flex items-start gap-2 text-sm text-muted">
        <UIcon name="i-lucide-eye" class="mt-0.5 size-4 shrink-0" />
        <span>
          Colorblind? You can still play. The odd circle is only lighter or
          darker than the rest, never a different hue, so the game works with
          most types of color blindness.
        </span>
      </p>
    </UContainer>
  </div>
</template>
