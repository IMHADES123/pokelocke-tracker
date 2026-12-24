import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // App instalable y que abre sin internet. Los datos de la API se guardan aparte
    // (src/offline.js); aquí se guardan la app, las imágenes y las consultas a PokéAPI.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'PokéLocke Tracker',
        short_name: 'PokéLocke',
        description: 'Registro de retos Locke de Hades y Kore',
        lang: 'es',
        start_url: '/',
        display: 'standalone',
        background_color: '#0d0d12',
        theme_color: '#0d0d12',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        // Todo lo de la app queda guardado: código, datos de la Guía (movimientos por juego en
        // public/data, ~0.4 MB comprimido) y los sprites chicos de los 1,025 Pokémon (~1 MB)
        globPatterns: ['**/*.{js,css,html,svg,png,json,webmanifest}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        runtimeCaching: [
          {
            // Consultas a PokéAPI (autocompletar, evoluciones): lo ya buscado sirve sin internet
            urlPattern: ({ url }) => url.hostname === 'pokeapi.co',
            handler: 'CacheFirst',
            options: {
              cacheName: 'pokeapi',
              expiration: { maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Imágenes de los Pokémon (sprites de GitHub u otras URLs)
            // (también las que la app pide por adelantado con fetch: el arte de sus Pokémon, ver warmImages)
            urlPattern: ({ request, url }) => url.origin !== self.location.origin && (
              request.destination === 'image'
              || (request.destination === '' && /\.(png|jpe?g|gif|webp)$/i.test(url.pathname))),
            handler: 'CacheFirst',
            options: {
              cacheName: 'imagenes',
              expiration: { maxEntries: 800, maxAgeSeconds: 60 * 60 * 24 * 365, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
})
