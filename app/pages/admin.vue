<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";
import { refDebounced } from "@vueuse/core";

useSeoMeta({ title: "Admin · Colorize", robots: "noindex, nofollow" });

const token = useAdminToken();
const api = useAdminApi();
const toast = useToast();

// --- Sign in -------------------------------------------------------------

const tokenInput = ref("");
const authError = ref("");

const unlock = () => {
  authError.value = "";
  token.value = tokenInput.value.trim();
  tokenInput.value = "";
};

const lock = () => {
  token.value = "";
  selected.value = [];
  expanded.value = null;
};

/** Sign out on a bad token; say so when admin is off on the server */
const checkAuth = (error: unknown) => {
  const status = errorStatus(error);
  if (status === 401) {
    authError.value = "That token is not right.";
    lock();
  } else if (status === 404) {
    authError.value =
      "Admin is turned off. Set NUXT_ADMIN_TOKEN on the server to turn it on.";
    lock();
  }
};

// --- Overview ------------------------------------------------------------

const {
  data: overview,
  status: overviewStatus,
  error: overviewError,
  refresh: refreshOverview,
} = useAsyncData(
  "admin-overview",
  () =>
    token.value
      ? api<AdminOverview>("/api/admin/overview")
      : Promise.resolve(null),
  { watch: [token] },
);
watch(overviewError, checkAuth);

const percent = (part: number, whole: number) =>
  whole ? `${Math.round((part / whole) * 100)}%` : "-";

const stats = computed(() => {
  const t = overview.value?.totals;
  if (!t) return [];
  return [
    {
      label: "Games saved",
      value: t.games.toLocaleString(),
      note: `${t.games7d.toLocaleString()} in 7 days`,
    },
    {
      label: "Last 24 hours",
      value: t.games24h.toLocaleString(),
      note: `of ${t.started24h.toLocaleString()} started`,
    },
    {
      label: "Flagged",
      featured: true,
      value: t.flagged.toLocaleString(),
      note: `${percent(t.flagged, t.games)} kept off the board`,
    },
    {
      label: "Players",
      value: t.players.toLocaleString(),
      note: "distinct names",
    },
    {
      label: "IPs",
      value: t.ips.toLocaleString(),
      note: "distinct addresses",
    },
  ];
});

const dayMax = computed(() =>
  Math.max(1, ...(overview.value?.days ?? []).map((d) => d.games)),
);
const dayFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

// --- Games ---------------------------------------------------------------

const filters = reactive({
  mode: "all",
  status: "all",
  sort: "recent",
  flag: undefined as string | undefined,
});
const search = ref("");
const debouncedSearch = refDebounced(search, 300);
const page = ref(1);

watch([filters, debouncedSearch], () => {
  page.value = 1;
});

const modeItems = [
  { label: "All modes", value: "all" },
  ...GAME_MODES.map((m) => ({
    label: m[0]!.toUpperCase() + m.slice(1),
    value: m,
  })),
];
const statusItems = [
  { label: "Any status", value: "all" },
  { label: "On leaderboard", value: "listed" },
  { label: "Flagged", value: "flagged" },
  { label: "Listed, keyboard", value: "keyboard" },
];
const sortItems = [
  { label: "Newest", value: "recent" },
  { label: "Top score", value: "score" },
];

const {
  data: gamesPage,
  status: gamesStatus,
  error: gamesError,
  refresh: refreshGames,
} = useAsyncData(
  "admin-games",
  () =>
    token.value
      ? api<AdminGamesPage>("/api/admin/games", {
          query: {
            ...filters,
            search: debouncedSearch.value || undefined,
            page: page.value,
          },
        })
      : Promise.resolve(null),
  { watch: [token, filters, debouncedSearch, page] },
);
watch(gamesError, checkAuth);

const games = computed(() => gamesPage.value?.games ?? []);

const refreshAll = () => Promise.all([refreshOverview(), refreshGames()]);

const showIp = (ip: string) => {
  search.value = ip;
  filters.flag = undefined;
  filters.status = "all";
};
const showFlag = (flag: string) => {
  filters.flag = filters.flag === flag ? undefined : flag;
};

const expanded = ref<string | null>(null);
const toggle = (id: string) => {
  expanded.value = expanded.value === id ? null : id;
};

// --- Selection and actions ---------------------------------------------

const selected = ref<string[]>([]);
watch(games, () => {
  const onPage = new Set(games.value.map((g) => g.id));
  selected.value = selected.value.filter((id) => onPage.has(id));
});

const allSelected = computed<boolean | "indeterminate">(() => {
  if (!selected.value.length) return false;
  return selected.value.length === games.value.length ? true : "indeterminate";
});
const selectAll = (value: boolean | "indeterminate") => {
  selected.value = value === true ? games.value.map((g) => g.id) : [];
};
const select = (id: string, value: boolean | "indeterminate") => {
  selected.value =
    value === true
      ? [...selected.value, id]
      : selected.value.filter((s) => s !== id);
};

const busy = ref(false);
const confirmDelete = ref<string[] | null>(null);

/** Replace the loaded page: its data is a shallow ref, so edit by copy */
const updateGames = (
  change: (list: AdminGame[]) => AdminGame[],
  removed = 0,
) => {
  if (!gamesPage.value) return;
  gamesPage.value = {
    games: change(gamesPage.value.games),
    total: gamesPage.value.total - removed,
  };
};

const plural = (n: number) => `${n} game${n === 1 ? "" : "s"}`;

/**
 * Change games, then update the list here: a refetch could hit a replica
 * that has not seen the change yet.
 */
const setHidden = async (ids: string[], hidden: boolean) => {
  busy.value = true;
  try {
    const { changed } = await api<{ changed: number }>("/api/admin/games", {
      method: "PATCH",
      body: { ids, hidden },
    });
    updateGames((list) =>
      list.map((game) => {
        if (!ids.includes(game.id)) return game;
        if (!hidden) return { ...game, flags: [] };
        return game.flags.length
          ? game
          : { ...game, flags: [ADMIN_HIDDEN_FLAG] };
      }),
    );
    selected.value = [];
    toast.add({
      title: hidden
        ? `Hid ${plural(changed)} from the leaderboard`
        : `Put ${plural(changed)} back on the leaderboard`,
      color: "success",
      icon: "i-lucide-check",
    });
    void refreshOverview();
  } catch (error) {
    checkAuth(error);
    toast.add({
      title: "Could not change those games",
      description: (error as Error).message,
      color: "error",
    });
  } finally {
    busy.value = false;
  }
};

const remove = async (ids: string[]) => {
  busy.value = true;
  try {
    const { deleted } = await api<{ deleted: number }>("/api/admin/games", {
      method: "DELETE",
      body: { ids },
    });
    updateGames((list) => list.filter((g) => !ids.includes(g.id)), deleted);
    selected.value = [];
    confirmDelete.value = null;
    toast.add({
      title: `Deleted ${plural(deleted)}`,
      color: "success",
      icon: "i-lucide-trash-2",
    });
    void refreshOverview();
  } catch (error) {
    checkAuth(error);
    toast.add({
      title: "Could not delete",
      description: (error as Error).message,
      color: "error",
    });
  } finally {
    busy.value = false;
  }
};

const copy = async (text: string) => {
  await navigator.clipboard.writeText(text);
  toast.add({ title: "Copied", icon: "i-lucide-copy", duration: 1500 });
};

const rowActions = (game: AdminGame): DropdownMenuItem[][] => [
  [
    {
      label: expanded.value === game.id ? "Hide details" : "Details",
      icon: "i-lucide-panel-bottom-open",
      onSelect: () => toggle(game.id),
    },
    ...(game.ip
      ? [
          {
            label: `All games from this IP (${game.ipGames})`,
            icon: "i-lucide-network",
            onSelect: () => showIp(game.ip!),
          },
        ]
      : []),
    {
      label: "Copy game ID",
      icon: "i-lucide-copy",
      onSelect: () => copy(game.id),
    },
  ],
  [
    game.flags.length
      ? {
          label: "Put back on leaderboard",
          icon: "i-lucide-eye",
          onSelect: () => setHidden([game.id], false),
        }
      : {
          label: "Hide from leaderboard",
          icon: "i-lucide-eye-off",
          onSelect: () => setHidden([game.id], true),
        },
    {
      label: "Delete",
      icon: "i-lucide-trash-2",
      color: "error",
      onSelect: () => {
        confirmDelete.value = [game.id];
      },
    },
  ],
];

// --- Formatting ----------------------------------------------------------

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
const fullDate = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});
const ago = (iso: string) => {
  const seconds = (new Date(iso).getTime() - Date.now()) / 1000;
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ["second", 60],
    ["minute", 60],
    ["hour", 24],
    ["day", 30],
    ["month", 12],
    ["year", Infinity],
  ];
  let value = seconds;
  for (const [unit, size] of steps) {
    if (Math.abs(value) < size) return relative.format(Math.round(value), unit);
    value /= size;
  }
  return "";
};
const seconds = (ms: number | null) =>
  ms === null ? "-" : `${(ms / 1000).toFixed(1)}s`;
const place = (game: AdminGame) =>
  [game.city, game.country].filter(Boolean).join(", ") || "-";
</script>

<template>
  <UContainer class="max-w-6xl py-8">
    <!-- Locked -->
    <div v-if="!token" class="mx-auto max-w-sm py-16">
      <h1 class="mb-6 text-3xl font-black tracking-tight text-highlighted">
        Admin
      </h1>
      <form @submit.prevent="unlock">
        <label
          for="admin-token"
          class="mb-1.5 block text-sm font-medium text-highlighted"
        >
          Admin token
        </label>
        <div class="flex gap-2">
          <UInput
            id="admin-token"
            v-model="tokenInput"
            type="password"
            autocomplete="current-password"
            autofocus
            class="flex-1"
          />
          <UButton type="submit" :disabled="!tokenInput.trim()">
            Unlock
          </UButton>
        </div>
      </form>
      <p v-if="authError" class="mt-3 text-sm text-error">{{ authError }}</p>
    </div>

    <template v-else>
      <div class="mb-6 flex items-end justify-between gap-4">
        <h1 class="text-3xl font-black tracking-tight text-highlighted">
          Admin
        </h1>
        <div class="flex gap-1">
          <UButton
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="ghost"
            aria-label="Refresh"
            :loading="overviewStatus === 'pending' || gamesStatus === 'pending'"
            @click="refreshAll()"
          />
          <UButton
            icon="i-lucide-lock"
            color="neutral"
            variant="ghost"
            label="Lock"
            @click="lock"
          />
        </div>
      </div>

      <UAlert
        v-if="overviewError && !overview"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Could not load the overview"
        :description="overviewError.statusMessage"
        class="mb-6"
      />

      <template v-if="overview">
        <!-- Totals -->
        <div class="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
          <div
            v-for="stat in stats"
            :key="stat.label"
            class="rounded-2xl border p-4"
            :class="
              stat.featured
                ? 'border-warning/40 bg-warning/5'
                : 'border-default bg-elevated/40'
            "
          >
            <p class="text-xs text-muted">{{ stat.label }}</p>
            <p
              class="mt-1 font-bold tabular-nums"
              :class="
                stat.featured
                  ? 'text-3xl text-warning'
                  : 'text-xl text-highlighted'
              "
            >
              {{ stat.value }}
            </p>
            <p class="mt-0.5 text-xs text-muted">{{ stat.note }}</p>
          </div>
        </div>

        <div class="mb-6 grid gap-4 lg:grid-cols-3">
          <!-- Games per day -->
          <section
            class="rounded-2xl border border-default bg-elevated/40 p-4 lg:col-span-2"
          >
            <div class="mb-3 flex items-center justify-between">
              <h2 class="font-semibold text-highlighted">
                Games per day (UTC)
              </h2>
              <span class="flex gap-3 text-xs text-muted">
                <span class="flex items-center gap-1">
                  <span class="size-2.5 rounded-sm bg-primary" /> Listed
                </span>
                <span class="flex items-center gap-1">
                  <span class="size-2.5 rounded-sm bg-warning" /> Flagged
                </span>
              </span>
            </div>
            <div class="flex h-36 items-end gap-1">
              <div
                v-for="day in overview.days"
                :key="day.day"
                class="flex h-full flex-1 items-end border-b border-default"
                :title="`${dayFormat.format(new Date(day.day))}: ${day.games} games, ${day.flagged} flagged`"
              >
                <div
                  class="flex w-full flex-col overflow-hidden rounded-t-sm"
                  :style="{ height: `${(day.games / dayMax) * 100}%` }"
                >
                  <div class="bg-warning" :style="{ flexGrow: day.flagged }" />
                  <div
                    class="bg-primary"
                    :style="{ flexGrow: day.games - day.flagged }"
                  />
                </div>
              </div>
            </div>
            <div class="mt-1 flex justify-between text-[11px] text-muted">
              <span>{{
                dayFormat.format(new Date(overview.days[0]!.day))
              }}</span>
              <span>Today</span>
            </div>
          </section>

          <!-- Flag reasons -->
          <section class="rounded-2xl border border-default bg-elevated/40 p-4">
            <h2 class="mb-3 font-semibold text-highlighted">Flag reasons</h2>
            <p v-if="!overview.flags.length" class="text-sm text-muted">
              Nothing flagged yet.
            </p>
            <ul class="space-y-1">
              <li v-for="item in overview.flags" :key="item.flag">
                <button
                  type="button"
                  class="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-elevated"
                  :class="filters.flag === item.flag ? 'bg-warning/10' : ''"
                  :title="FLAG_DESCRIPTIONS[item.flag]"
                  @click="showFlag(item.flag)"
                >
                  <span class="truncate">{{ item.flag }}</span>
                  <span class="font-mono text-muted tabular-nums">
                    {{ item.games.toLocaleString() }}
                  </span>
                </button>
              </li>
            </ul>
          </section>
        </div>

        <div class="mb-8 grid gap-4 lg:grid-cols-3">
          <!-- Modes -->
          <section class="rounded-2xl border border-default bg-elevated/40 p-4">
            <h2 class="mb-3 font-semibold text-highlighted">Modes</h2>
            <table class="w-full text-sm tabular-nums">
              <thead class="text-left text-xs text-muted">
                <tr>
                  <th class="pb-1 font-normal">Mode</th>
                  <th class="pb-1 text-right font-normal">Games</th>
                  <th class="pb-1 text-right font-normal">Flagged</th>
                  <th class="pb-1 text-right font-normal">Top</th>
                  <th class="pb-1 text-right font-normal">Avg</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="m in overview.modes" :key="m.mode">
                  <td class="py-1 capitalize">{{ m.mode }}</td>
                  <td class="py-1 text-right">
                    {{ m.games.toLocaleString() }}
                  </td>
                  <td class="py-1 text-right">
                    {{ m.flagged.toLocaleString() }}
                  </td>
                  <td class="py-1 text-right font-mono">
                    {{ m.topScore?.toLocaleString() ?? "-" }}
                  </td>
                  <td class="py-1 text-right font-mono">
                    {{ m.avgScore?.toLocaleString() ?? "-" }}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          <!-- Busiest IPs -->
          <section
            class="rounded-2xl border border-default bg-elevated/40 p-4 lg:col-span-2"
          >
            <h2 class="mb-3 font-semibold text-highlighted">Busiest IPs</h2>
            <div class="overflow-x-auto">
              <table class="w-full text-sm tabular-nums">
                <thead class="text-left text-xs text-muted">
                  <tr>
                    <th class="pb-1 font-normal">IP</th>
                    <th class="pb-1 text-right font-normal">Games</th>
                    <th class="pb-1 text-right font-normal">Flagged</th>
                    <th class="pb-1 text-right font-normal">Names</th>
                    <th class="pb-1 text-right font-normal">Best</th>
                    <th class="pb-1 text-right font-normal">Last seen</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in overview.ips" :key="row.ip">
                    <td class="py-1">
                      <button
                        type="button"
                        class="font-mono text-xs text-primary hover:underline"
                        @click="showIp(row.ip)"
                      >
                        {{ row.ip }}
                      </button>
                      <span v-if="row.country" class="ml-1 text-xs text-muted">
                        {{ row.country }}
                      </span>
                    </td>
                    <td class="py-1 text-right">{{ row.games }}</td>
                    <td
                      class="py-1 text-right"
                      :class="row.flagged ? 'text-warning' : ''"
                    >
                      {{ row.flagged }}
                    </td>
                    <td
                      class="py-1 text-right"
                      :class="row.names > 3 ? 'text-warning' : ''"
                    >
                      {{ row.names }}
                    </td>
                    <td class="py-1 text-right font-mono">
                      {{ row.topScore.toLocaleString() }}
                    </td>
                    <td class="py-1 text-right text-muted">
                      {{ ago(row.lastSeen) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p
              v-if="overview.countries.length"
              class="mt-3 flex flex-wrap gap-1.5 border-t border-default pt-3"
            >
              <UBadge
                v-for="c in overview.countries"
                :key="c.country ?? 'unknown'"
                color="neutral"
                variant="subtle"
                size="sm"
              >
                {{ c.country ?? "Unknown" }} · {{ c.games }}
              </UBadge>
            </p>
          </section>
        </div>
      </template>

      <!-- Games -->
      <section>
        <div class="mb-3 flex flex-wrap items-center gap-2">
          <h2 class="mr-auto text-xl font-bold text-highlighted">
            Games
            <span
              v-if="gamesPage"
              class="text-base font-normal text-muted tabular-nums"
            >
              {{ gamesPage.total.toLocaleString() }}
            </span>
          </h2>
          <UInput
            v-model="search"
            icon="i-lucide-search"
            placeholder="Name, IP or game ID"
            class="w-full sm:w-56"
            :ui="{ trailing: 'pe-1' }"
          >
            <template v-if="search" #trailing>
              <UButton
                icon="i-lucide-x"
                color="neutral"
                variant="link"
                size="sm"
                aria-label="Clear search"
                @click="search = ''"
              />
            </template>
          </UInput>
          <USelect v-model="filters.mode" :items="modeItems" class="w-32" />
          <USelect v-model="filters.status" :items="statusItems" class="w-40" />
          <USelect v-model="filters.sort" :items="sortItems" class="w-32" />
        </div>

        <div
          v-if="filters.flag"
          class="mb-3 flex items-center gap-2 text-sm text-muted"
        >
          Only games flagged
          <UBadge color="warning" variant="subtle">{{ filters.flag }}</UBadge>
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-x"
            label="Clear"
            @click="filters.flag = undefined"
          />
        </div>

        <!-- Bulk actions -->
        <div
          v-if="selected.length"
          class="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2"
        >
          <span class="mr-auto text-sm font-medium">
            {{ plural(selected.length) }} selected
          </span>
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-eye-off"
            label="Hide"
            :loading="busy"
            @click="setHidden(selected, true)"
          />
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-eye"
            label="Put back"
            :loading="busy"
            @click="setHidden(selected, false)"
          />
          <UButton
            size="sm"
            color="error"
            icon="i-lucide-trash-2"
            label="Delete"
            :loading="busy"
            @click="confirmDelete = [...selected]"
          />
        </div>

        <UAlert
          v-if="gamesError && !gamesPage"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="Could not load games"
          :description="gamesError.statusMessage"
        />

        <div
          v-else
          class="overflow-x-auto rounded-2xl border border-default bg-elevated/20"
        >
          <table class="w-full text-sm">
            <thead class="bg-elevated text-left text-xs text-muted">
              <tr>
                <th class="w-10 px-3 py-2">
                  <UCheckbox
                    :model-value="allSelected"
                    :disabled="!games.length"
                    aria-label="Select all on this page"
                    @update:model-value="selectAll"
                  />
                </th>
                <th class="px-3 py-2">Player</th>
                <th class="px-3 py-2 text-right">Score</th>
                <th class="px-3 py-2 text-right">Correct</th>
                <th class="px-3 py-2 text-right">Took</th>
                <th class="px-3 py-2">IP</th>
                <th class="px-3 py-2">Where</th>
                <th class="px-3 py-2">Status</th>
                <th class="px-3 py-2">Saved</th>
                <th class="w-10 px-3 py-2" />
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr v-if="!games.length">
                <td colspan="10" class="px-3 py-10 text-center text-muted">
                  {{
                    gamesStatus === "pending" ? "Loading…" : "No games match."
                  }}
                </td>
              </tr>
              <template v-for="game in games" :key="game.id">
                <tr
                  class="cursor-pointer hover:bg-elevated/60"
                  :class="[
                    selected.includes(game.id) ? 'bg-primary/5' : '',
                    game.flags.length ? 'text-muted' : '',
                  ]"
                  @click="toggle(game.id)"
                >
                  <td class="px-3 py-2" @click.stop>
                    <UCheckbox
                      :model-value="selected.includes(game.id)"
                      :aria-label="`Select ${game.name}`"
                      @update:model-value="select(game.id, $event)"
                    />
                  </td>
                  <td class="max-w-48 px-3 py-2">
                    <div class="flex items-center gap-1.5">
                      <span class="truncate font-medium text-highlighted">
                        {{ game.name }}
                      </span>
                      <UBadge
                        v-if="game.offensive"
                        color="error"
                        variant="subtle"
                        size="sm"
                      >
                        offensive
                      </UBadge>
                    </div>
                    <span class="text-xs text-muted capitalize">
                      {{ game.mode }}
                    </span>
                  </td>
                  <td
                    class="px-3 py-2 text-right font-mono text-highlighted tabular-nums"
                  >
                    {{ game.score.toLocaleString() }}
                  </td>
                  <td class="px-3 py-2 text-right tabular-nums">
                    {{ game.correct }}/{{ game.roundCount }}
                  </td>
                  <td class="px-3 py-2 text-right tabular-nums">
                    {{ seconds(game.durationMs) }}
                  </td>
                  <td class="px-3 py-2 whitespace-nowrap" @click.stop>
                    <button
                      v-if="game.ip"
                      type="button"
                      class="font-mono text-xs hover:text-primary hover:underline"
                      @click="showIp(game.ip)"
                    >
                      {{ game.ip }}
                    </button>
                    <span v-else class="text-muted">-</span>
                    <UBadge
                      v-if="game.ipGames > 1"
                      color="neutral"
                      variant="subtle"
                      size="sm"
                      class="ml-1"
                    >
                      ×{{ game.ipGames }}
                    </UBadge>
                  </td>
                  <td class="max-w-36 truncate px-3 py-2 text-xs">
                    {{ place(game) }}
                  </td>
                  <td class="px-3 py-2">
                    <div v-if="game.flags.length" class="flex flex-wrap gap-1">
                      <UBadge
                        v-for="flag in game.flags"
                        :key="flag"
                        :color="
                          flag === ADMIN_HIDDEN_FLAG ? 'neutral' : 'warning'
                        "
                        variant="subtle"
                        size="sm"
                        :title="FLAG_DESCRIPTIONS[flag]"
                      >
                        {{ flag }}
                      </UBadge>
                    </div>
                    <UBadge v-else color="success" variant="subtle" size="sm">
                      listed
                    </UBadge>
                  </td>
                  <td
                    class="px-3 py-2 text-xs whitespace-nowrap text-muted"
                    :title="fullDate.format(new Date(game.createdAt))"
                  >
                    {{ ago(game.createdAt) }}
                  </td>
                  <td class="px-3 py-2" @click.stop>
                    <UDropdownMenu
                      :items="rowActions(game)"
                      :content="{ align: 'end' }"
                    >
                      <UButton
                        icon="i-lucide-ellipsis-vertical"
                        color="neutral"
                        variant="ghost"
                        size="sm"
                        aria-label="Actions"
                      />
                    </UDropdownMenu>
                  </td>
                </tr>
                <tr v-if="expanded === game.id">
                  <td colspan="10" class="p-0">
                    <AdminGamePanel :id="game.id" />
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>

        <div
          v-if="gamesPage && gamesPage.total > ADMIN_PAGE_SIZE"
          class="mt-4 flex justify-center"
        >
          <UPagination
            v-model:page="page"
            :total="gamesPage.total"
            :items-per-page="ADMIN_PAGE_SIZE"
          />
        </div>
      </section>
    </template>

    <UModal
      :open="!!confirmDelete"
      :title="`Delete ${plural(confirmDelete?.length ?? 0)}?`"
      description="They are removed from the database for good. To keep them but take them off the leaderboard, hide them instead."
      @update:open="(open) => !open && (confirmDelete = null)"
    >
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            label="Cancel"
            @click="confirmDelete = null"
          />
          <UButton
            color="error"
            icon="i-lucide-trash-2"
            label="Delete"
            :loading="busy"
            @click="confirmDelete && remove(confirmDelete)"
          />
        </div>
      </template>
    </UModal>
  </UContainer>
</template>
