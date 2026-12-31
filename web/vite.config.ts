import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { publicFirstPaint } from './scripts/public-first-paint.mjs';
import { routePreload } from './scripts/route-preload.mjs';

// https://vitejs.dev/config/
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        // Fold the smallest files (mostly single icons) into others: on a phone
        // each extra request costs more than its bytes.
        experimentalMinChunkSize: 1500,
        // React Router's data-router implementation is required by the
        // retry-safe navigation blockers. Keep it in a stable shared chunk so
        // platform-specific Rollup heuristics cannot fold it into the entry
        // bundle. The bundle gate counts this eager preload together with the
        // entry, so the split cannot hide initial-payload growth.
        manualChunks(id) {
          if (
            id.includes('/node_modules/react-router/') ||
            id.includes('/node_modules/react-router-dom/')
          ) {
            return 'react-router';
          }
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    // A different Shimizu app on this port must fail loudly instead of making
    // an auth test appear to exercise HåfaGPT.
    strictPort: true,
  },
  plugins: [
    react(),
    publicFirstPaint(),
    routePreload(),
    VitePWA({
      // Native registration owns updates. Activate migration workers immediately,
      // but never let the plugin's autoUpdate client reload an active session.
      injectRegister: false,
      includeAssets: ['favicon-day.ico', 'icon-180.png'],
      manifest: {
        name: 'HåfaGPT - Chamorro Language Tutor',
        short_name: 'HåfaGPT',
        description: "Learn Chamorro at home. Hear everyday phrases, look up words, read short stories and try the first lesson, free and with no account.",
        theme_color: '#FEFDFB',
        background_color: '#FEFDFB',
        display: 'standalone',
        scope: '/',
        start_url: '/',
        orientation: 'portrait-primary',
        lang: 'en',
        categories: ['education', 'lifestyle'],
        icons: [
          {
            src: 'icon-64.png',
            sizes: '64x64',
            type: 'image/png'
          },
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ],
        shortcuts: [
          {
            name: 'Chat with HåfaGPT',
            short_name: 'Chat',
            description: 'Start a conversation with the Chamorro AI tutor',
            url: '/chat',
            icons: [{ src: 'icon-192.png', sizes: '192x192' }],
          },
          {
            name: 'Daily Word',
            short_name: 'Daily Word',
            description: "Today's word in the dictionary",
            url: '/vocabulary',
            icons: [{ src: 'icon-192.png', sizes: '192x192' }],
          },
          {
            name: 'Flashcards',
            short_name: 'Flashcards',
            description: 'Practice with flashcards',
            url: '/flashcards',
            icons: [{ src: 'icon-192.png', sizes: '192x192' }],
          },
          {
            name: 'Quiz',
            short_name: 'Quiz',
            description: 'Test your Chamorro knowledge',
            url: '/quiz',
            icons: [{ src: 'icon-192.png', sizes: '192x192' }],
          },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        // Navigations must always receive the HTML from the active Netlify
        // deploy. Caching index.html was the root cause of blank startup pages
        // after a deploy removed the hashes referenced by stale markup.
        // HåfaGPT needs the network for authentication, AI, and progress. A
        // full asset precache adds little offline value but can trap returning
        // mobile profiles on an obsolete deploy, so keep this worker as an
        // update/migration worker without an application-shell cache.
        globPatterns: [],
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/.*\.supabase\.co\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'supabase-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 // 1 hour
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          }
        ]
      }
    })
  ],
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
});
