<script setup lang="ts">
// A tiny, untimed taste of the game for the landing page.
const hue = ref(330);
const odd = ref(4);
const found = ref(0);
const shake = ref(0);

const base = computed(() => `hsl(${hue.value} 80% 60%)`);
const changed = computed(() => `hsl(${hue.value} 80% 70%)`);

const reroll = () => {
  hue.value = Math.floor(Math.random() * 360);
  odd.value = Math.floor(Math.random() * 9);
};

const pick = (i: number) => {
  if (i === odd.value) {
    found.value++;
    reroll();
  } else {
    shake.value++;
  }
};

onMounted(reroll);
</script>

<template>
  <div class="relative">
    <div
      class="bg-brand absolute -inset-6 rounded-[2.5rem] opacity-25 blur-2xl"
      aria-hidden="true"
    />
    <div
      :key="shake"
      class="relative grid grid-cols-3 gap-3 rounded-3xl border border-default bg-elevated/70 p-4 shadow-xl backdrop-blur sm:gap-4 sm:p-5"
      :class="shake ? 'animate-shake' : ''"
    >
      <button
        v-for="i in 9"
        :key="`${i}-${hue}`"
        type="button"
        class="aspect-square w-16 animate-pop cursor-pointer touch-manipulation rounded-full transition-transform hover:scale-105 active:scale-90 sm:w-20"
        :style="{
          backgroundColor: i - 1 === odd ? changed : base,
          animationDelay: `${(i - 1) * 25}ms`,
        }"
        :aria-label="`Demo circle ${i}`"
        @click="pick(i - 1)"
      />
    </div>
    <p class="relative mt-4 text-center text-sm text-muted">
      <template v-if="found === 0">Try it: tap the odd one out</template>
      <template v-else>
        Nice! {{ found }} found.
        <NuxtLink to="/play" class="font-medium text-primary">
          Ready for the real thing?
        </NuxtLink>
      </template>
    </p>
  </div>
</template>
