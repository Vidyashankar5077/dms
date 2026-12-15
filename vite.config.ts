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
  test: {
    environment: 'jsdom',
    // Enables Testing Library's automatic cleanup between tests.
    globals: true,
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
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
