import pkg from "./package.json";

export default defineNuxtConfig({
  modules: ["@nuxt/ui", "@nuxtjs/robots", "@nuxtjs/sitemap"],

  devtools: { enabled: true },

  // Light mode only: disable Nuxt UI's color-mode integration
  ui: {
    colorMode: false,
  },

  // Used for canonical URLs, Open Graph images, sitemap.xml and robots.txt.
  // Set NUXT_SITE_URL in production (e.g. https://colorize.example.com).
  site: {
    name: "Colorize",
    description:
      "A fast color perception game. Spot the circle that's a different shade before the timer runs out, then climb the global leaderboard.",
    defaultLocale: "en",
  },

  app: {
    head: {
      htmlAttrs: { lang: "en" },
      meta: [
        {
          name: "viewport",
          content: "width=device-width, initial-scale=1, viewport-fit=cover",
        },
        { name: "color-scheme", content: "light only" },
        { name: "theme-color", content: "#ffffff" },
        { name: "apple-mobile-web-app-title", content: "Colorize" },
        { name: "mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      ],
      link: [
        { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
        { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
        { rel: "manifest", href: "/site.webmanifest" },
      ],
      script: [
        {
          src: "https://umami.sanjaysoundarajan.dev/mushroom",
          defer: true,
          "data-website-id": "0a988f1e-ed84-4c5e-987a-ec9168dd27f1",
        },
      ],
    },
  },

  css: ["~/assets/css/main.css"],

  runtimeConfig: {
    // Bearer token for /admin and /api/admin; set NUXT_ADMIN_TOKEN. Empty turns admin off.
    adminToken: "",
    public: {
      version: pkg.version,
    },
  },

  routeRules: {
    // Statistics live in localStorage, so render that page on the client only
    "/statistics": { ssr: false, robots: false, sitemap: false },
    // The token lives in localStorage, so the admin page is client-only too
    "/admin": { ssr: false, robots: false, sitemap: false },
  },

  compatibilityDate: "2026-12-01",
});
