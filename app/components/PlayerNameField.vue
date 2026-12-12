<script setup lang="ts">
defineProps<{ error?: string }>();

const name = defineModel<string>({ required: true });
</script>

<template>
  <div>
    <label
      for="player-name"
      class="mb-1.5 block text-sm font-medium text-highlighted"
    >
      Your name
    </label>
    <div class="flex flex-col gap-3 sm:flex-row">
      <UInput
        id="player-name"
        v-model="name"
        :maxlength="24"
        size="lg"
        class="flex-1"
        autocomplete="nickname"
        enterkeyhint="send"
        required
        :color="error ? 'error' : undefined"
        :highlight="!!error"
        :aria-invalid="!!error"
        :aria-describedby="error ? 'player-name-error' : undefined"
      />
      <!-- A button beside the input -->
      <slot />
    </div>
    <p
      v-if="error"
      id="player-name-error"
      role="alert"
      class="mt-2 text-sm text-error"
    >
      {{ error }}
    </p>
  </div>
</template>
