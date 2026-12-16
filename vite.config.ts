import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { Readable } from 'node:stream'
import { fileURLToPath, URL } from 'node:url'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * Serves `api/nl-search.ts` under `vite dev`, the way Vercel does in production, so AI search can be
 * tried locally.
 *
 * The Groq key is read here, in the Node process of the dev server, from `.env.local` / `.env`
 * (`GROQ_API_KEY`, deliberately NOT a `VITE_` variable). Vite only exposes `VITE_` variables to the browser, so the
 * key never reaches the client bundle. Only the two GROQ_ settings are passed on; the handler stays the
 * one that ships to production (same validation, same-origin check, rate limit).
 */
/** The two exports of `api/nl-search.ts` this plugin uses (typed here: the node tsconfig cannot import the .ts file). */
interface NlSearchModule {
  status: (deps: { env: Record<string, string | undefined> }) => Response
  handle: (
    request: Request,
    deps: { fetch: typeof fetch; env: Record<string, string | undefined> },
  ) => Promise<Response>
}

function nlSearchDevApi(): Plugin {
  let groq: Record<string, string> = {}
  return {
    name: 'dms-nl-search-dev-api',
    apply: 'serve',
    configResolved(config) {
      const all = loadEnv(config.mode, config.envDir || config.root, '')
      groq = Object.fromEntries(
        (['GROQ_API_KEY', 'GROQ_MODEL'] as const).flatMap((name) => (all[name] ? [[name, all[name]]] : [])),
      )
    },
    configureServer(server) {
      server.middlewares.use('/api/nl-search', async (req, res) => {
        try {
          const mod = (await server.ssrLoadModule('/api/nl-search.ts')) as NlSearchModule
          let response: Response
          if (req.method === 'GET') {
            response = mod.status({ env: groq })
          } else if (req.method === 'POST') {
            const headers = new Headers()
            for (const [name, value] of Object.entries(req.headers)) {
              if (typeof value === 'string') headers.set(name, value)
            }
            const body = await new Response(Readable.toWeb(req) as ReadableStream).text()
            const request = new Request(`http://${req.headers.host ?? 'localhost'}/api/nl-search`, {
              method: 'POST',
              headers,
              body,
            })
            response = await mod.handle(request, { fetch: globalThis.fetch.bind(globalThis), env: groq })
          } else {
            response = new Response(JSON.stringify({ error: 'method-not-allowed' }), {
              status: 405,
              headers: { 'content-type': 'application/json' },
            })
          }
          res.statusCode = response.status
          response.headers.forEach((value, name) => res.setHeader(name, value))
          res.end(await response.text())
        } catch {
          res.statusCode = 500
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ error: 'dev-api-failed' }))
        }
      })
    },
  }
}

/**
 * Same-origin route to the document bucket for `vite dev` and `vite preview`; production uses the
 * matching rewrite in `vercel.json`. Values repeat `src/constants/fileProxy.ts` (this config's
 * tsconfig cannot import from src/); `src/constants/fileProxy.test.ts` keeps all three in step.
 */
const FILE_PROXY_PREFIX = '/file-proxy'
const fileProxy = {
  [FILE_PROXY_PREFIX]: {
    target: 'https://allsoft-consulting.s3.ap-south-1.amazonaws.com',
    changeOrigin: true,
    rewrite: (path: string) => path.slice(FILE_PROXY_PREFIX.length),
  },
}

// https://vite.dev/config/
export default defineConfig({
  server: { proxy: fileProxy },
  preview: { proxy: fileProxy },
  plugins: [react(), tailwindcss(), nlSearchDevApi()],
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
    // Blank values count as "not set", so the response-field settings below start unmapped here
    // even when the local .env holds the verified ones.
    env: {
      VITE_API_BASE_URL: 'https://api.test.invalid/api/documentManagement',
      VITE_VALIDATE_OTP_TOKEN_PATH: '',
      VITE_SEARCH_ID_KEY: '',
      VITE_SEARCH_FILE_NAME_KEY: '',
      VITE_SEARCH_FILE_URL_KEY: '',
      VITE_FILE_BASE_URL: '',
    },
  },
})
