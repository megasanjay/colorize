<script setup lang="ts">
import { useEventListener } from "@vueuse/core";

usePageSeo({
  title: "Play",
  description:
    "15 rounds, three levels, one timer, or an endless run that gets harder every pick. Find the odd color out as fast as you can.",
});

const route = useRoute();
const router = useRouter();

// ?mode=endless links straight to endless mode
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

const game = useColorGame(mode);
const { record, bestScores } = useGameHistory();
const { submit } = useScoreSubmission();
const autoSubmit = useAutoSubmit();
const gameActive = useGameActive();
const bestScore = computed(() => bestScores.value[mode.value]);

const isNewBest = ref(false);

watch(game.status, (status) => {
  gameActive.value = status === "playing" || status === "countdown";
  if (status !== "over") return;

  isNewBest.value = game.totalScore.value > bestScore.value;
  const finished: GameRecord = {
    id: game.gameId.value,
    mode: mode.value,
    totalScore: game.totalScore.value,
    correct: game.correctCount.value,
    rounds: game.rounds.value,
    playedAt: new Date().toISOString(),
    submittable: game.submittable.value,
  };
  record(finished);
  // Does nothing without a valid name; the summary asks for one
  if (autoSubmit.value) void submit(finished);
  window.umami?.track("game-over", {
    mode: mode.value,
    score: game.totalScore.value,
  });
});

onBeforeUnmount(() => {
  gameActive.value = false;
});

// Green → amber → red as time runs out
const timerColor = computed(
  () => `hsl(${Math.round(game.timeLeft.value * 120)} 85% 50%)`,
);

const levelColor = {
  easy: "success",
  medium: "warning",
  hard: "error",
} as const;
// Smaller gaps as the grid grows
const gapClass: Record<number, string> = {
  3: "gap-4 sm:gap-5",
  4: "gap-3 sm:gap-4",
  5: "gap-2.5 sm:gap-3",
  6: "gap-2 sm:gap-2.5",
};

/** Endless mode's hardest round, for the start screen */
const endlessLimit = endlessConfig(Infinity);

const lastScore = computed(() => game.rounds.value.at(-1));

/**
 * The grid remounts each round, so the circle under a resting cursor would
 * pick up :hover and look different from the rest. Pause hover styling after
 * a pick until the pointer actually moves.
 */
const hoverPaused = ref(false);

const grid = useTemplateRef("grid");

/**
 * The circle arrow keys move from. Kept as a row and column, so it stays in
 * place between rounds and when the grid grows.
 */
const cursor = ref({ row: 1, col: 1 });
const cursorIndex = computed(() => {
  const { size } = game.config.value;
  return (
    Math.min(cursor.value.row, size - 1) * size +
    Math.min(cursor.value.col, size - 1)
  );
});
const setCursor = (index: number) => {
  const { size } = game.config.value;
  cursor.value = { row: Math.floor(index / size), col: index % size };
};
const focusCursor = () => {
  (grid.value?.children[cursorIndex.value] as HTMLElement | undefined)?.focus();
};

/** The last input was a key, not a pointer */
let usingKeyboard = false;
useEventListener(
  "pointerdown",
  () => {
    usingKeyboard = false;
  },
  { capture: true },
);

useEventListener("keydown", (event: KeyboardEvent) => {
  if (!event.isTrusted) return;
  usingKeyboard = true;
  if (game.status.value !== "playing") return;
  // Focus carries over to the next round, so a held Enter would pick in every one
  if (event.key === "Enter" && event.repeat) {
    event.preventDefault();
    return;
  }

  const key = ARROW_KEYS.findIndex((k) => k === event.key);
  if (key === -1 || event.altKey || event.ctrlKey || event.metaKey) return;
  // Arrows would scroll the page
  event.preventDefault();
  // One press, one step: a held key's repeats would look like a script's
  if (event.repeat) return;
  game.recordKey(key);

  const { size } = game.config.value;
  const row = Math.floor(cursorIndex.value / size);
  const col = cursorIndex.value % size;
  const clamp = (n: number) => Math.min(size - 1, Math.max(0, n));
  cursor.value = {
    row: clamp(row + (key === 2 ? 1 : key === 0 ? -1 : 0)),
    col: clamp(col + (key === 1 ? 1 : key === 3 ? -1 : 0)),
  };
  focusCursor();
});

watch(game.status, (status) => {
  if (status === "countdown") cursor.value = { row: 1, col: 1 };
});

// Each round replaces the grid, which drops focus: give it back to keyboard
// players, unless they have moved on to something else, like Quit
watch(
  [game.status, game.round],
  ([status]) => {
    if (status !== "playing" || !usingKeyboard) return;
    const active = document.activeElement;
    if (!active || active === document.body) focusCursor();
  },
  { flush: "post" },
);

/** Thousandths of the grid's width and height, from its top left */
const gridPosition = (event: PointerEvent) => {
  const rect = grid.value?.getBoundingClientRect();
  if (!rect?.width) return null;
  return {
    x: Math.round(((event.clientX - rect.left) / rect.width) * 1000),
    y: Math.round(((event.clientY - rect.top) / rect.height) * 1000),
  };
};

// The whole path, not just over the grid, so the server can see how the pointer got there
useEventListener("pointermove", (event: PointerEvent) => {
  if (!event.isTrusted || game.status.value !== "playing") return;
  const position = gridPosition(event);
  if (position) game.recordMove(position.x, position.y);
});

/** The press that made the last pick, to time how long it was held */
let press: { pointerId: number; timeStamp: number; round: number } | null =
  null;

useEventListener("pointerup", (event: PointerEvent) => {
  if (!press || event.pointerId !== press.pointerId) return;
  game.setHold(press.round, Math.round(event.timeStamp - press.timeStamp));
  press = null;
});

const describeTap = (event: PointerEvent): PointerTap => {
  const circle = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const radius = circle.width / 2 || 1;
  const position = gridPosition(event) ?? { x: 0, y: 0 };
  return {
    type:
      event.pointerType === "touch" || event.pointerType === "pen"
        ? event.pointerType
        : "mouse",
    ...position,
    cx: Math.round(((event.clientX - circle.left - radius) / radius) * 1000),
    cy: Math.round(((event.clientY - circle.top - radius) / radius) * 1000),
    hold: null,
    width: Math.round(event.width * 10) / 10,
    height: Math.round(event.height * 10) / 10,
    pressure: Math.round(event.pressure * 1000) / 1000,
  };
};

// Taps made by scripts (element.click(), dispatchEvent) are not trusted: ignore them
const onPointer = (event: PointerEvent, index: number) => {
  if (!event.isTrusted) return;
  hoverPaused.value = true;
  press = {
    pointerId: event.pointerId,
    timeStamp: event.timeStamp,
    round: game.round.value,
  };
  game.pick(index, describeTap(event));
};

const onPointerMove = (event: PointerEvent) => {
  if (hoverPaused.value && (event.movementX || event.movementY)) {
    hoverPaused.value = false;
  }
};

// Keyboard activation (Enter/Space) fires click with detail 0; taps use pointerdown
const onClick = (event: MouseEvent, index: number) => {
  if (event.isTrusted && event.detail === 0) game.pick(index);
};
</script>

<template>
  <UContainer
    class="flex min-h-[calc(100dvh-var(--ui-header-height)-var(--tab-bar-height))] max-w-xl flex-col py-6 lg:min-h-[calc(100dvh-var(--ui-header-height)-8rem)]"
  >
    <!-- Start screen -->
    <div
      v-if="game.status.value === 'idle'"
      class="flex flex-1 animate-rise flex-col items-center justify-center gap-8 text-center"
    >
      <div class="grid grid-cols-3 gap-2.5" aria-hidden="true">
        <span
          v-for="i in 9"
          :key="i"
          class="bg-brand size-10 animate-float rounded-full"
          :class="i === 6 ? 'opacity-60' : ''"
          :style="{ animationDelay: `${i * 120}ms` }"
        />
      </div>

      <div>
        <h1 class="text-4xl font-black tracking-tight text-highlighted">
          Ready?
        </h1>
        <p v-if="mode === 'standard'" class="mt-3 text-toned">
          {{ TOTAL_ROUNDS }} rounds. Tap the odd color before the bar runs out.
        </p>
        <p v-else class="mt-3 text-toned">
          Colors get closer with every correct pick. {{ ENDLESS_LIVES }} misses
          and you're out.
        </p>
      </div>

      <UTabs
        v-model="mode"
        :items="modeTabs"
        :content="false"
        class="w-full max-w-xs"
      />

      <div
        v-if="mode === 'standard'"
        class="flex flex-wrap justify-center gap-2"
      >
        <UBadge
          v-for="(d, key) in DIFFICULTIES"
          :key="key"
          :color="levelColor[key]"
          variant="subtle"
          size="lg"
        >
          {{ d.label }} · {{ d.size }}×{{ d.size }} ·
          {{ d.timeLimitMs / 1000 }}s
        </UBadge>
      </div>
      <div v-else class="flex flex-wrap justify-center gap-2">
        <UBadge color="error" variant="subtle" size="lg" icon="i-lucide-heart">
          {{ ENDLESS_LIVES }} lives
        </UBadge>
        <UBadge color="neutral" variant="subtle" size="lg">
          Grid up to {{ endlessLimit.size }}×{{ endlessLimit.size }}
        </UBadge>
        <UBadge color="neutral" variant="subtle" size="lg">
          Down to {{ endlessLimit.timeLimitMs / 1000 }}s
        </UBadge>
      </div>

      <div class="flex w-full max-w-xs flex-col items-center gap-3">
        <UButton
          size="xl"
          block
          class="rounded-full shadow-lg shadow-primary/25"
          data-umami-event="start-game"
          @click="game.start()"
        >
          Start game
        </UButton>
        <p class="hidden text-sm text-muted lg:block">
          On a keyboard: arrow keys to move, Enter to pick
        </p>
        <p v-if="bestScore" class="text-sm text-muted">
          Your best:
          <span class="font-semibold text-highlighted tabular-nums">{{
            bestScore.toLocaleString()
          }}</span>
        </p>
      </div>
    </div>

    <!-- Countdown -->
    <div
      v-else-if="game.status.value === 'countdown'"
      class="flex flex-1 items-center justify-center"
      aria-live="assertive"
    >
      <span
        :key="game.countdown.value"
        class="text-brand animate-pop text-9xl font-black tabular-nums"
      >
        {{ game.countdown.value }}
      </span>
    </div>

    <!-- Playing -->
    <div
      v-else-if="game.status.value === 'playing'"
      class="flex flex-1 flex-col gap-4 select-none"
    >
      <div class="flex items-center justify-between gap-3">
        <div v-if="mode === 'endless'" class="flex items-center gap-2">
          <span class="text-sm font-semibold text-highlighted tabular-nums">
            {{ game.round.value }}
          </span>
          <span
            class="flex gap-0.5"
            role="img"
            :aria-label="`${game.lives.value} of ${ENDLESS_LIVES} lives left`"
          >
            <UIcon
              v-for="i in ENDLESS_LIVES"
              :key="i"
              :name="
                i <= game.lives.value ? 'i-lucide-heart' : 'i-lucide-heart-off'
              "
              class="size-4"
              :class="i <= game.lives.value ? 'text-error' : 'text-dimmed'"
            />
          </span>
          <UBadge
            :label="`ΔE ${(game.config.value.colorDelta * 100).toFixed(1)}`"
            title="How different the odd color is"
            color="neutral"
            variant="subtle"
            class="tabular-nums"
          />
        </div>
        <div v-else class="flex items-center gap-2">
          <span class="text-sm font-semibold text-highlighted tabular-nums">
            {{ game.round.value
            }}<span class="text-muted">/{{ TOTAL_ROUNDS }}</span>
          </span>
          <UBadge
            :key="game.difficulty.value"
            :label="DIFFICULTIES[game.difficulty.value].label"
            :color="levelColor[game.difficulty.value]"
            variant="subtle"
            class="animate-pop"
          />
        </div>

        <div class="relative text-right">
          <span
            class="font-mono text-lg font-bold text-highlighted tabular-nums"
          >
            {{ game.totalScore.value.toLocaleString() }}
          </span>
          <span
            v-if="lastScore && game.lastResult.value"
            :key="game.lastResult.value.id"
            class="pointer-events-none absolute top-full right-0 animate-rise text-xs font-semibold tabular-nums"
            :class="
              lastScore.result === 'correct' ? 'text-success' : 'text-error'
            "
          >
            {{
              lastScore.result === "correct"
                ? `+${lastScore.score.toLocaleString()}`
                : lastScore.result === "timeout"
                  ? "Too slow"
                  : "Miss"
            }}
          </span>
        </div>
      </div>

      <div
        class="h-2.5 w-full overflow-hidden rounded-full bg-accented"
        role="progressbar"
        aria-label="Time left"
        :aria-valuenow="Math.round(game.timeLeft.value * 100)"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <div
          class="h-full rounded-full"
          :style="{
            width: `${game.timeLeft.value * 100}%`,
            backgroundColor: timerColor,
          }"
        />
      </div>

      <div class="flex flex-1 items-center justify-center py-2">
        <div
          ref="grid"
          :key="`${game.lastResult.value?.id ?? 0}-${game.lastResult.value?.result}`"
          class="grid aspect-square w-full max-w-md touch-manipulation"
          :class="[
            gapClass[game.config.value.size],
            game.lastResult.value && game.lastResult.value.result !== 'correct'
              ? 'animate-shake'
              : '',
          ]"
          :style="{
            gridTemplateColumns: `repeat(${game.config.value.size}, minmax(0, 1fr))`,
          }"
          @pointermove="onPointerMove"
        >
          <button
            v-for="i in game.cellCount.value"
            :key="i"
            type="button"
            class="aspect-square w-full cursor-pointer rounded-full shadow-sm transition-transform duration-100 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-90"
            :class="hoverPaused ? '' : 'lg:hover:scale-105'"
            :style="{
              backgroundColor:
                i - 1 === game.oddIndex.value
                  ? game.changedColor.value
                  : game.baseColor.value,
            }"
            :aria-label="`Circle ${i}`"
            :tabindex="i - 1 === cursorIndex ? 0 : -1"
            @focus="setCursor(i - 1)"
            @pointerdown.prevent="onPointer($event, i - 1)"
            @click="onClick($event, i - 1)"
          />
        </div>
      </div>

      <div class="flex justify-center">
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          icon="i-lucide-x"
          @click="game.quit()"
        >
          Quit
        </UButton>
      </div>
    </div>

    <GameSummary
      v-else
      :mode="mode"
      :game-id="game.gameId.value"
      :rounds="game.rounds.value"
      :total-score="game.totalScore.value"
      :correct="game.correctCount.value"
      :is-new-best="isNewBest"
      @play-again="game.start()"
    />
  </UContainer>
</template>
