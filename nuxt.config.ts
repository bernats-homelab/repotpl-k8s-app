// The app: a single-page client on the Nitro node server. Telemetry starts before Nitro (the --import in the Dockerfile),
// so this file has nothing of it. Everything read from the environment at run time is listed in runtimeConfig.
export default defineNuxtConfig({
  compatibilityDate: '2026-11-01',
  ssr: false,
  devtools: { enabled: false },
  modules: ['@vite-pwa/nuxt'],
  runtimeConfig: {
    appVersion: 'dev',
  },
  nitro: {
    preset: 'node-server',
    prerender: { routes: ['/'] },
  },
  pwa: {
    registerType: 'autoUpdate',
    manifest: {
      name: 'App template',
      short_name: 'App',
      description: 'A Nuxt app on the homelab platform',
      lang: 'en',
      display: 'standalone',
      start_url: '/',
      theme_color: '#2f855a',
      background_color: '#ffffff',
    },
    workbox: {
      navigateFallback: '/',
      // The API and the probes are never served from the app shell.
      navigateFallbackDenylist: [/^\/api\//, /^\/healthz$/, /^\/readyz$/],
    },
  },
})
