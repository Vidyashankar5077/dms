import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        // Stable vendor chunks: they change far less often than app code, so a returning
        // visitor re-downloads only the (small) app chunk after a deploy.
        codeSplitting: {
          groups: [
            { name: 'react-vendor', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 40 },
            { name: 'router-vendor', test: /node_modules[\\/](react-router|react-router-dom)[\\/]/, priority: 30 },
            { name: 'query-vendor', test: /node_modules[\\/]@tanstack[\\/]/, priority: 30 },
            { name: 'http-vendor', test: /node_modules[\\/]axios[\\/]/, priority: 30 },
            {
              name: 'ui-vendor',
              test: /node_modules[\\/](@radix-ui|radix-ui|@floating-ui|sonner|lucide-react|aria-hidden|react-remove-scroll[\w-]*|react-style-singleton|use-callback-ref|use-sidecar|get-nonce)[\\/]/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    // Enables Testing Library's automatic cleanup between tests.
    globals: true,
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'api/**/*.test.ts'],
    // In-memory IndexedDB for the offline cache (jsdom has none).
    setupFiles: ['src/test/setup.ts'],
    // Component tests import a large module graph (Radix, TanStack, react-day-picker);
    // the first test of each file can take several seconds when files run in parallel.
    testTimeout: 20_000,
    hookTimeout: 20_000,
    // Independent of any developer's local .env file.
    env: { VITE_API_BASE_URL: 'https://api.test.invalid/api/documentManagement' },
  },
})
