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
    // Independent of any developer's local .env file.
    env: { VITE_API_BASE_URL: 'https://api.test.invalid/api/documentManagement' },
  },
})
