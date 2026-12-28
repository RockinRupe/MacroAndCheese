import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'macro-and-cheese',
        short_name: 'macros',
        description: 'Personal training and bodyweight tracker',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Cache the app shell only. API responses are deliberately NOT cached: a stale
        // day total is worse than a visible error, and offline writes are a later phase.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // three.js is bigger than the rest of the app put together, and is no use offline
        // without the demo files, so it is fetched the first time a demo is opened.
        globIgnores: ['**/node_modules/**/*', '**/ExercisePlayer-*.js'],
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  resolve: {
    alias: { '@shared': resolve(root, '../shared/src') },
  },
  server: {
    host: true, // bind 0.0.0.0 so the dev server is reachable over Tailscale
    port: 5174,
    proxy: { '/api': 'http://localhost:5175' },
  },
});
