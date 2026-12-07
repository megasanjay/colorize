<script setup lang="ts">
usePageSeo({
  title: "Leaderboard",
  description:
    "The top Colorize players. See who has the sharpest eyes and fastest fingers.",
});

const route = useRoute();
const router = useRouter();

const mode = computed<GameMode>({
  get: () => (route.query.mode === "endless" ? "endless" : "standard"),
  set: (value) => {
    void router.replace({
      query: { ...route.query, mode: value === "endless" ? value : undefined },
    });
  },
});
const modeTabs = [
  { label: "Standard", value: "standard", icon: "i-lucide-layers" },
  { label: "Endless", value: "endless", icon: "i-lucide-infinity" },
];

const { data, status, error, refresh } = await useFetch("/api/leaderboard", {
  query: { mode },
  default: () => [],
});
const playerName = usePlayerName();

const podium = computed(() => data.value.slice(0, 3));
const rest = computed(() => data.value.slice(3));
// Visual order on the podium: 2nd, 1st, 3rd
const podiumOrder = computed(() =>
  [podium.value[1], podium.value[0], podium.value[2]].filter(
    (e): e is LeaderboardEntry => !!e,
  ),
);

const isMe = (name: string) =>
  !!playerName.value &&
  name.toLowerCase() === playerName.value.trim().toLowerCase();

const playLink = computed(() => ({
  path: "/play",
  query: mode.value === "endless" ? { mode: mode.value } : {},
}));

const medal = ["🥇", "🥈", "🥉"];
const podiumHeight = ["h-28", "h-20", "h-16"];
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
</script>

<template>
  <UContainer class="max-w-2xl py-8">
    <div class="mb-8 flex items-end justify-between gap-4">
      <div>
        <h1 class="text-3xl font-black tracking-tight text-highlighted">
          Leaderboard
        </h1>
        <p class="mt-1 text-muted">
          Top {{ data.length || 50 }}
          {{ mode === "endless" ? "endless runs" : "games" }}
          of all time.
        </p>
      </div>
      <UButton
        icon="i-lucide-refresh-cw"
        color="neutral"
        variant="ghost"
        aria-label="Refresh"
        :loading="status === 'pending'"
        @click="refresh()"
      />
    </div>

    <UTabs v-model="mode" :items="modeTabs" :content="false" class="mb-6" />

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load the leaderboard"
      :description="error.statusMessage"
    />

    <UEmpty
      v-else-if="!data.length && status !== 'pending'"
      icon="i-lucide-trophy"
      title="No scores yet"
      description="Be the first name on the board."
      :actions="[{ label: 'Play', icon: 'i-lucide-play', to: playLink }]"
    />

    <template v-else>
      <!-- Podium -->
      <div class="mb-6 grid grid-cols-3 items-end gap-2 sm:gap-4">
        <div
          v-for="entry in podiumOrder"
          :key="entry.rank"
          class="flex animate-rise flex-col items-center text-center"
          :style="{ animationDelay: `${entry.rank * 80}ms` }"
        >
          <div class="relative">
            <PlayerAvatar
              :name="entry.name"
              :delay-ms="entry.rank * 80 + 150"
              float
              :class="
                entry.rank === 1 ? 'size-20 sm:size-24' : 'size-14 sm:size-16'
              "
            />
            <span class="absolute -right-1 -bottom-1 text-xl sm:text-2xl">
              {{ medal[entry.rank - 1] }}
            </span>
          </div>
          <span
            class="mt-1 w-full truncate px-1 text-sm font-semibold text-highlighted"
            :class="isMe(entry.name) ? 'text-primary' : ''"
          >
            {{ entry.name }}
          </span>
          <span class="font-mono text-xs text-muted tabular-nums sm:text-sm">
            {{ entry.score.toLocaleString() }}
          </span>
          <div
            class="mt-2 w-full rounded-t-2xl"
            :class="[
              podiumHeight[entry.rank - 1],
              entry.rank === 1
                ? 'bg-brand'
                : 'border border-b-0 border-default bg-elevated',
            ]"
          />
        </div>
      </div>

      <!-- Everyone else -->
      <ol
        v-if="rest.length"
        class="divide-y divide-default overflow-hidden rounded-2xl border border-default bg-elevated/40"
      >
        <li
          v-for="entry in rest"
          :key="entry.rank"
          class="flex items-center gap-3 px-4 py-3"
          :class="isMe(entry.name) ? 'bg-primary/10' : ''"
        >
          <span class="w-7 text-sm font-semibold text-muted tabular-nums">
            {{ entry.rank }}
          </span>
          <PlayerAvatar
            :name="entry.name"
            :delay-ms="Math.min(entry.rank - 3, 12) * 40"
            class="size-10"
          />
          <div class="min-w-0 flex-1">
            <p class="truncate font-medium text-highlighted">
              {{ entry.name }}
              <UBadge
                v-if="isMe(entry.name)"
                size="sm"
                variant="subtle"
                class="ml-1 align-middle"
              >
                You
              </UBadge>
            </p>
            <p class="text-xs text-muted">
              {{ entry.correct
              }}{{ mode === "standard" ? `/${TOTAL_ROUNDS}` : "" }} correct ·
              {{ dateFormat.format(new Date(entry.createdAt)) }}
            </p>
          </div>
          <span class="font-mono font-semibold text-highlighted tabular-nums">
            {{ entry.score.toLocaleString() }}
          </span>
        </li>
      </ol>
    </template>

    <div class="mt-8 flex justify-center">
      <UButton
        :to="playLink"
        size="lg"
        icon="i-lucide-play"
        class="rounded-full px-6"
      >
        Think you can beat them?
      </UButton>
    </div>
  </UContainer>
</template>
