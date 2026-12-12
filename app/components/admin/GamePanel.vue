<script setup lang="ts">
/** Everything stored about one game, loaded when its row is opened */
const props = defineProps<{ id: string }>();

const api = useAdminApi();
const { data, status, error } = useAsyncData(`admin-game-${props.id}`, () =>
  api<AdminGameDetail>(`/api/admin/games/${encodeURIComponent(props.id)}`),
);

const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "medium",
});

const device = computed(() => {
  const d = data.value?.device;
  if (!d) return [];
  return [
    ["Screen", `${d.screenWidth}×${d.screenHeight} @${d.pixelRatio}x`],
    ["Viewport", `${d.viewportWidth}×${d.viewportHeight}`],
    ["Timezone", d.timezone],
    ["Language", d.language],
    ["Touch points", d.touchPoints],
    ["Coarse pointer", d.coarsePointer ? "yes" : "no"],
  ].map(([label, value]) => ({ label: String(label), value: String(value) }));
});

const details = computed(() => {
  const g = data.value;
  if (!g) return [];
  const location = [g.city, g.region, g.country].filter(Boolean).join(", ");
  return [
    { label: "Game ID", value: g.id, mono: true },
    { label: "Saved", value: dateFormat.format(new Date(g.createdAt)) },
    {
      label: "Start to submit",
      value:
        g.durationMs === null ? "-" : `${(g.durationMs / 1000).toFixed(1)}s`,
    },
    {
      label: "Least play time",
      value: `${(playTime.value / 1000).toFixed(1)}s`,
    },
    { label: "IP", value: g.ip ?? "-", mono: true },
    { label: "Location", value: location || "-" },
    { label: "Accept-Language", value: g.acceptLanguage ?? "-" },
    { label: "User agent", value: g.userAgent ?? "-" },
  ];
});

// Sum of the picks' times plus the countdown, as the server checks it
const playTime = computed(
  () =>
    (data.value?.rounds ?? []).reduce((sum, r) => sum + (r.ms ?? 0), 0) +
    COUNTDOWN_FROM * COUNTDOWN_STEP_MS,
);

const ARROWS = ["↑", "→", "↓", "←"];

/** Each arrow press and when it came, such as "→ 310  ↓ 452" */
const formatKeys = (keys: number[]) =>
  keys
    .flatMap((ms, i) =>
      i % 2 === 0 ? [`${ARROWS[keys[i + 1]!] ?? "?"} ${ms}`] : [],
    )
    .join("  ");

const rounds = computed(() =>
  (data.value?.rounds ?? []).map((round, i) => {
    const input = data.value?.input?.[i];
    const tap = input?.tap;
    return {
      ...round,
      number: i + 1,
      tapType: tap?.type ?? (input?.keyboard ? "keyboard" : "-"),
      hold: tap?.hold ?? null,
      // Distance from the circle's center, as a percent of its radius
      offCenter: tap ? Math.round(Math.hypot(tap.cx, tap.cy) / 10) : null,
      keys: input?.keys?.length ? formatKeys(input.keys) : null,
      samples: input?.trail ? input.trail.length / 3 : null,
    };
  }),
);

const resultIcon = {
  correct: "i-lucide-circle-check",
  wrong: "i-lucide-circle-x",
  timeout: "i-lucide-hourglass",
} as const;
const resultColor = {
  correct: "text-success",
  wrong: "text-error",
  timeout: "text-warning",
} as const;
</script>

<template>
  <div class="space-y-4 bg-elevated/40 p-4">
    <p v-if="status === 'pending'" class="text-sm text-muted">Loading…</p>
    <UAlert
      v-else-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load this game"
      :description="error.statusMessage"
    />

    <template v-else-if="data">
      <div v-if="data.flags.length" class="space-y-1">
        <p
          v-for="flag in data.flags"
          :key="flag"
          class="flex items-center gap-2 text-sm"
        >
          <UBadge color="warning" variant="subtle" size="sm">{{ flag }}</UBadge>
          <span class="text-muted">{{ FLAG_DESCRIPTIONS[flag] ?? "" }}</span>
        </p>
      </div>

      <dl class="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div v-for="item in [...details, ...device]" :key="item.label">
          <dt class="text-xs text-muted">{{ item.label }}</dt>
          <dd
            class="break-all text-highlighted"
            :class="'mono' in item && item.mono ? 'font-mono text-xs' : ''"
          >
            {{ item.value }}
          </dd>
        </div>
      </dl>

      <div class="overflow-x-auto rounded-lg border border-default">
        <table class="w-full text-sm">
          <thead class="bg-elevated text-left text-xs text-muted">
            <tr>
              <th class="px-3 py-2">Round</th>
              <th class="px-3 py-2">Result</th>
              <th class="px-3 py-2 text-right">Pick</th>
              <th class="px-3 py-2 text-right">Time</th>
              <th class="px-3 py-2 text-right">Score</th>
              <th class="px-3 py-2">Input</th>
              <th class="px-3 py-2 text-right">Hold</th>
              <th class="px-3 py-2 text-right">Off center</th>
              <th class="px-3 py-2 text-right">Trail</th>
              <th class="px-3 py-2">Keys (ms)</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default tabular-nums">
            <tr v-for="round in rounds" :key="round.number">
              <td class="px-3 py-1.5 text-muted">{{ round.number }}</td>
              <td class="px-3 py-1.5">
                <span
                  class="inline-flex items-center gap-1"
                  :class="resultColor[round.result]"
                >
                  <UIcon :name="resultIcon[round.result]" class="size-4" />
                  {{ round.result }}
                </span>
              </td>
              <td class="px-3 py-1.5 text-right">{{ round.pick ?? "-" }}</td>
              <td class="px-3 py-1.5 text-right">
                {{ round.ms === undefined ? "-" : `${round.ms} ms` }}
              </td>
              <td class="px-3 py-1.5 text-right font-mono">
                {{ round.score.toLocaleString() }}
              </td>
              <td class="px-3 py-1.5">{{ round.tapType }}</td>
              <td class="px-3 py-1.5 text-right">
                {{ round.hold === null ? "-" : `${round.hold} ms` }}
              </td>
              <td class="px-3 py-1.5 text-right">
                {{ round.offCenter === null ? "-" : `${round.offCenter}%` }}
              </td>
              <td class="px-3 py-1.5 text-right">
                {{ round.samples ?? "-" }}
              </td>
              <td class="px-3 py-1.5 font-mono text-xs whitespace-pre">
                {{ round.keys ?? "-" }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="!data.input" class="text-xs text-muted">
        No pointer data. This game was saved before the app recorded it.
      </p>
    </template>
  </div>
</template>
