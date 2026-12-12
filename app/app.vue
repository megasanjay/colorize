<script setup lang="ts">
import type { NavigationMenuItem } from "@nuxt/ui";

const { version } = useRuntimeConfig().public;
const site = useSiteConfig();
const route = useRoute();
const gameActive = useGameActive();

const links: NavigationMenuItem[] = [
  { label: "Play", to: "/play", icon: "i-lucide-play" },
  { label: "Leaderboard", to: "/leaderboard", icon: "i-lucide-trophy" },
  { label: "Statistics", to: "/statistics", icon: "i-lucide-chart-column" },
];

const tabs = [
  { label: "Home", to: "/", icon: "i-lucide-house" },
  ...links.map((l) => ({ label: l.label!, to: l.to as string, icon: l.icon! })),
];

// Absolute URLs for link previews; fall back to relative in local dev
const absolute = (path: string) =>
  site.url ? new URL(path, site.url).toString() : path;

useSeoMeta({
  ogType: "website",
  ogSiteName: "Colorize",
  ogImage: absolute("/og-image.png"),
  ogImageWidth: 1200,
  ogImageHeight: 630,
  ogImageAlt: "Colorize: find the odd color out",
  twitterCard: "summary_large_image",
  twitterImage: absolute("/og-image.png"),
});

useHead({
  link: () =>
    site.url ? [{ rel: "canonical", href: absolute(route.path) }] : [],
  bodyAttrs: {
    class: computed(() => (gameActive.value ? "game-active" : "")),
  },
  script: [
    {
      type: "application/ld+json",
      innerHTML: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "VideoGame",
        name: "Colorize",
        description: site.description,
        ...(site.url ? { url: site.url } : {}),
        genre: ["Puzzle", "Casual"],
        gamePlatform: "Web browser",
        applicationCategory: "Game",
        operatingSystem: "Any",
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      }),
    },
  ],
});
</script>

<template>
  <UApp :toaster="{ position: 'top-center' }">
    <UHeader
      :toggle="false"
      :ui="{ root: 'border-b border-default/60 bg-default/80 backdrop-blur' }"
    >
      <template #title>
        <span class="flex items-center gap-2 text-lg font-extrabold">
          <img src="/favicon.svg" alt="" class="size-7" />
          <span class="text-brand">Colorize</span>
        </span>
      </template>

      <UNavigationMenu :items="links" />

      <template #right>
        <UButton
          to="https://github.com/megasanjay/colorize"
          target="_blank"
          icon="i-lucide-github"
          color="neutral"
          variant="ghost"
          aria-label="GitHub"
          class="hidden sm:inline-flex"
        />
      </template>
    </UHeader>

    <UMain
      class="pb-[calc(var(--tab-bar-height)+env(safe-area-inset-bottom))] lg:pb-0"
    >
      <NuxtPage />
    </UMain>

    <UFooter class="hidden lg:block">
      <template #left>
        <p class="text-sm text-muted">Colorize v{{ version }}</p>
      </template>

      <template #right>
        <NuxtLink
          to="https://sanjaysoundarajan.dev/"
          target="_blank"
          rel="noopener"
          class="text-sm text-muted transition-colors hover:text-default"
        >
          Made by Sanjay
        </NuxtLink>
      </template>
    </UFooter>

    <!-- Mobile tab bar -->
    <nav
      v-show="!gameActive"
      aria-label="Primary"
      class="fixed inset-x-0 bottom-0 z-40 border-t border-default/60 bg-default/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden"
    >
      <ul class="mx-auto grid h-(--tab-bar-height) max-w-md grid-cols-4">
        <li v-for="tab in tabs" :key="tab.to">
          <NuxtLink
            :to="tab.to"
            class="flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted transition-colors active:scale-95"
            exact-active-class="!text-primary"
          >
            <UIcon :name="tab.icon" class="size-6" />
            {{ tab.label }}
          </NuxtLink>
        </li>
      </ul>
    </nav>
  </UApp>
</template>
