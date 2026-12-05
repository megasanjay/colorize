<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    name: string;
    /** Stagger the pop-in, e.g. by rank */
    delayMs?: number;
    /** Keep gently bobbing after the pop-in */
    float?: boolean;
  }>(),
  { delayMs: 0, float: false },
);

// Case-insensitive, like the leaderboard's "You" match
const src = computed(
  () =>
    `https://api.dicebear.com/11.x/clay/svg?backgroundColor=00000000&seed=${encodeURIComponent(props.name.trim().toLowerCase())}`,
);
</script>

<template>
  <span
    class="inline-block shrink-0 animate-pop [animation-fill-mode:both]"
    :style="{ animationDelay: `${delayMs}ms` }"
  >
    <span
      class="block size-full"
      :class="float ? 'animate-float' : ''"
      :style="float ? { animationDelay: `${delayMs * 4}ms` } : undefined"
    >
      <img
        :src="src"
        alt=""
        width="100"
        height="100"
        loading="lazy"
        decoding="async"
        class="size-full hover:animate-wiggle"
      />
    </span>
  </span>
</template>
