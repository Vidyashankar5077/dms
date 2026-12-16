/**
 * Same-origin route to the bucket where the Allsoft API stores documents.
 *
 * Verified against the live API (2026-12-16): a search row's `file_url` is a pre-signed S3 URL on
 * this host (valid for 30 minutes), and the bucket sends no CORS headers. The browser can therefore
 * not `fetch()` the bytes cross-origin, which preview, download and the ZIP worker all need.
 *
 * URLs on this host are rewritten to `FILE_PROXY_PREFIX` + path + query on the app's own origin:
 *   - production: `vercel.json` rewrites that prefix to the bucket (Vercel's edge proxy, no function);
 *   - `vite dev` / `vite preview`: `vite.config.ts` proxies it the same way.
 * The query string (the S3 signature) is passed through unchanged, so only links the API handed out
 * work, and only until they expire. Both config files repeat these two values; `fileProxy.test.ts`
 * checks that they stay in step.
 */
export const FILE_PROXY_HOST = 'allsoft-consulting.s3.ap-south-1.amazonaws.com'

export const FILE_PROXY_PREFIX = '/file-proxy'
