# Document Management System (DMS) — Frontend

React + TypeScript front end for the Allsoft Document Management System assignment. Users sign in
with a mobile OTP, upload and tag documents, search and filter them, preview PDFs and images, and
download files individually or as a ZIP. It also covers the mandatory advanced requirements:
optimistic updates with rollback, a virtualised result list, ZIP generation in a Web Worker,
runtime schema validation, and an offline cache.

| | |
|---|---|
| GitHub repository | `<add the repository URL here>` |
| Live deployment (Vercel) | `<add the production URL here>` |

> **Read this first: two things the backend does not let me finish**
>
> 1. **Sign-in is not verified against the real API.** The success body of `validateOTP` (where the
>    token sits) has never been observed, because that needs a registered mobile number and a real
>    OTP. The app therefore **fails closed** and refuses to guess. Once the real response is known,
>    set `VITE_VALIDATE_OTP_TOKEN_PATH` (for example `data.token`); no code change is needed.
>    See [Known backend API limitations](#known-backend-api-limitations).
> 2. **There is no Delete endpoint** (nor download, nor tag edit) in the Postman collection, so delete is
>    not implemented. A fake one would be misleading, so there is none.
>
> To try everything end to end without a registered number, use the clearly labelled
> [local mock API](#try-it-without-a-registered-number-local-mock-api).

## Contents

1. [Technology stack](#technology-stack)
2. [Installation](#installation)
3. [Environment variables](#environment-variables)
4. [Development commands](#development-commands)
5. [Build](#build)
6. [Application features](#application-features)
7. [API integration](#api-integration)
8. [Architecture and project structure](#architecture-and-project-structure)
9. [Testing](#testing)
10. [Deployment (Vercel)](#deployment-vercel)
11. [Security](#security)
12. [Known backend API limitations](#known-backend-api-limitations)

## Technology stack

| Area | Choice |
|---|---|
| Framework | React 19, TypeScript (strict), Vite 8 |
| Routing | React Router 7 (lazy-loaded routes, protected routes) |
| Server state | TanStack Query 5 (mutations with `onMutate` / `onError` / `onSettled`) |
| Forms and validation | React Hook Form, **Zod 4** (forms, request payloads and API responses) |
| HTTP | Axios (one client, `token` header, typed error normalisation) |
| UI | Tailwind CSS v4, shadcn/ui (Radix), Lucide icons, Sonner toasts, react-day-picker |
| Virtualisation | `@tanstack/react-virtual` |
| ZIP | `fflate` inside a native Web Worker |
| Offline cache | IndexedDB through `idb` |
| Tests | Vitest 5, Testing Library, jsdom, `fake-indexeddb` |
| Lint | oxlint |

## Installation

Requirements: **Node.js 22.12 or newer** (Vitest and Vite require it) and npm.

```bash
git clone <repository-url>
cd <repository-folder>
npm install
cp .env.example .env     # Windows PowerShell: Copy-Item .env.example .env
npm run dev              # http://localhost:5173
```

The default `.env` already points at the real API, so no edits are needed to get started.

### Try it without a registered number (local mock API)

The real backend only sends an OTP to registered numbers, so an evaluator cannot sign in with it.
`scripts/mock-api.mjs` is a small local server that implements the same five endpoints
(`generateOTP`, `validateOTP`, `saveDocumentEntry`, `searchDocumentEntry`, `documentTags`) with
**1,500 sample documents**, real PDFs and images for preview, download and ZIP, and switches that
simulate failures.

```bash
npm run mock:api      # terminal 1: mock API on http://localhost:4181
npm run dev:mock      # terminal 2: the app, configured by .env.mock
```

Sign in with mobile **`9000000000`** and OTP **`123456`**.

Simulate problems while the app runs (use `=0` to switch off again):

| URL | Effect |
|---|---|
| `http://localhost:4181/__ctl?down=1` | Drops every connection: exercises the **offline cache** |
| `http://localhost:4181/__ctl?failUpload=1` | Uploads answer HTTP 500: exercises **optimistic rollback** |
| `http://localhost:4181/__ctl?holdUpload=1` | Uploads take 4 s: lets you watch the **Syncing** row |

> **The mock's response bodies are invented.** The real success responses have not been observed
> (see [limitations](#known-backend-api-limitations)). The mock proves that the app's request side, state
> handling, preview, ZIP and offline behaviour work; it does not prove the real backend's response
> format. `.env.mock` contains no secrets.

## Environment variables

Copy `.env.example` to `.env`. All variables are read in one place (`src/config/env.ts`) and
validated with Zod at start-up; a missing or malformed value stops the app with a descriptive error.
**Never put secrets in `VITE_*` variables: they are bundled into the client.**

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `VITE_API_BASE_URL` | yes | – | API base URL, for example `https://apis.allsoft.co/api/documentManagement` |
| `VITE_VALIDATE_OTP_TOKEN_PATH` | for sign-in | unset | Dot path to the token in the `validateOTP` success body, for example `data.token`. While unset, sign-in fails closed and shows the masked response structure |
| `VITE_SEARCH_FILE_URL_KEY` | for real preview/download/ZIP | unset | Field of a search row that holds the file URL (see [limitations](#known-backend-api-limitations)) |
| `VITE_SEARCH_FILE_NAME_KEY` | no | unset | Field holding the file name |
| `VITE_SEARCH_ID_KEY` | no | unset | Field holding the document id |
| `VITE_FILE_BASE_URL` | no | unset | Origin used to resolve relative file URLs |
| `VITE_DEMO_FILES` | no | `true` | `false` hides the labelled demo-files option on the search page |
| `VITE_MAX_UPLOAD_MB` | no | `10` | Client-side upload size cap (the server's limit is unknown) |
| `VITE_MINOR_HEADS_PERSONAL` | no | John, Tom, Emily, Sophia, Michael | Names offered for *Personal* (comma-separated) |
| `VITE_MINOR_HEADS_PROFESSIONAL` | no | Accounts, HR, IT, Finance, Legal, Operations | Departments offered for *Professional* |

The API has no master-data endpoint, so the second dropdown (names/departments) is static,
configurable sample data.

## Development commands

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server against the API in `.env` |
| `npm run dev:mock` | Dev server against the local mock API (`.env.mock`) |
| `npm run mock:api` | Start the local mock API |
| `npm run lint` | Lint with oxlint |
| `npm test` | Run all unit/component tests once |
| `npm run test:watch` | Tests in watch mode |
| `npx tsc -b` | Type-check only |

In development only, `/ui-states` shows a gallery of the shared loading, empty and error states.

## Build

```bash
npm run build      # tsc -b (type-check) + vite build  ->  dist/
npm run preview    # serve dist/ locally
```

The build is split into vendor chunks (React, router, TanStack, Axios, UI libraries), lazily loaded
routes, and a separate worker chunk for the ZIP worker (`fflate` is only in that chunk). The largest
chunk is about 220 kB (68 kB gzip); the build has no size warnings.

## Application features

**Authentication.** Two-step mobile OTP login (`/generateOTP`, then `/validateOTP`) with client-side
validation, a resend countdown, and the server's messages shown on failure. The token is sent in the
`token` header on every later request. The session is kept in `localStorage` (`dms.session`), a 401
ends it, and signing out (in any tab) clears in-memory data and the offline cache. Protected routes
return you to the page you asked for after sign-in. `/admin/users` is the **static** user-creation
form from the brief (username and password, validated, nothing is sent: the API has no user endpoints).

**Upload.** Document date picker; *Personal / Professional* category (`major_head`); a dependent
dropdown of names or departments (`minor_head`); tag chips that search existing tags
(`/documentTags`, debounced) and create new ones (saved by the backend with the document); remarks;
one file. **Only PDF and images are accepted**, checked three ways: declared type, size, and the
file's actual content (magic bytes), so a renamed file is rejected. Progress, cancel and duplicate
protection are built in.

**Search.** Category, name/department, free text, tags and from/to dates, all optional. Filters
and the page live in the URL (`/search?major=…&tag=…&page=2&size=25`), so refresh, back/forward and
shared links restore the same results. Server-side pagination with page sizes up to 1,000, loading
skeletons, empty and error states.

**Preview and download.** A preview dialog with Previous/Next shows PDFs (browser viewer) and
images; anything else shows an "unsupported type" message with a download option. The type is
decided from the file's bytes, never from its name. Each row has Preview and Download; **Download all
as ZIP** gathers every matching result (up to 5,000) or just the selected rows.

**Advanced requirements (PDF section 6).**

| # | Requirement | Implementation |
|---|---|---|
| 6.1 | Optimistic UI with rollback | `useMutation` with `onMutate`/`onError`/`onSettled`. An upload appears instantly under *Recent uploads* and as a **Syncing** row in cached search results; new tags are added to cached suggestions. On failure exactly that upload's changes are rolled back, with Retry and Edit again. Uploads run concurrently. **Delete is not implemented: no endpoint exists** |
| 6.2 | Virtualised rendering | `@tanstack/react-virtual` over an ARIA table (`role=table/row/cell`, `aria-rowcount`/`aria-rowindex`), a focusable scroll region and a sticky header. 1,000 rows in a page keep about 16–25 rows in the DOM |
| 6.3 | ZIP in a Web Worker | `fflate` in a native module worker. Inputs are Zod-validated, progress and cancel are supported, and worker construction errors, `error`, `messageerror`, a 90 s stall and out-of-memory conditions become typed, user-readable errors |
| 6.4 | Runtime validation | Zod validates forms, request payloads and **every API response**. A response that does not match fails closed with an `unexpected-response` error showing only its structure (keys and types), never values |
| 6.5 | Offline fallback | Every successful search page is saved to IndexedDB (`idb`). If a later search fails because the network is down or the request times out, the saved copy is shown with a banner and an *Offline* header pill, and it refreshes automatically when connectivity returns. Entries expire after 24 h, are versioned, scoped to the signed-in user, re-validated on read, capped at 30 and cleared on sign-out. Business, 5xx and malformed-response errors are **not** hidden by the cache. Uploads are not queued offline |

**Other.** Responsive layout (collapsible sidebar and drawer on mobile, tables collapse columns by
breakpoint, no horizontal scrolling down to 320 px), keyboard and screen-reader support (labels,
`aria-live` toasts, focus management in dialogs), loading/empty/error states throughout.

## API integration

Base URL: `VITE_API_BASE_URL`. All five endpoints are `POST`, authenticated with the **`token`**
header (not `Authorization`).

| Endpoint | Used for | Request | Verified against the live API |
|---|---|---|---|
| `/generateOTP` | request an OTP | `{ mobile_number }` | failure only (unregistered number) |
| `/validateOTP` | verify OTP, receive token | `{ mobile_number, otp }` | failure only (wrong OTP) |
| `/saveDocumentEntry` | upload | multipart: `file` + `data` (JSON **string**: `major_head`, `minor_head`, `document_date` `DD-MM-YYYY`, `document_remarks`, `tags: [{tag_name}]`, `user_id`) | request built as specified; success body unobserved |
| `/searchDocumentEntry` | search | `major_head`, `minor_head`, `from_date`, `to_date`, `tags: [{tag_name}]`, `uploaded_by`, `start`, `length`, `filterId`, `search: { value }` | request built as specified; response unobserved |
| `/documentTags` | tag suggestions | `{ term }` | request built as specified; response unobserved |

Behaviour that **was** verified against the live API: failures are HTTP 200 with
`{ "status": false, "data" | "message": … }` (unknown OTP number, wrong OTP); a missing or invalid
token gives HTTP 401 `{ "message": "Un-Authorized Request.", "status": false }`; CORS allows any
origin and the headers `token, content-type` (so a Vercel-hosted app can call it directly). The
client never sets `Content-Type` for multipart uploads (the browser adds the boundary).

Every response passes through an adapter (`src/adapters/`) and a Zod schema (`src/schemas/api/`)
before the UI sees it. Adapters are the only place that knows response shapes, which is what makes
the unobserved ones a configuration change rather than a rewrite. Full details, assumptions
register and error matrix: [`docs/API_INTEGRATION_DOCUMENTATION.md`](docs/API_INTEGRATION_DOCUMENTATION.md).

## Architecture and project structure

```
src/
  components/  ui (shadcn) · common · layout · upload · search · documents
  pages/       route-level screens (lazy loaded)
  routes/      router, protected / public-only routes
  hooks/       TanStack Query hooks (search, upload, tags), ZIP job, online status
  services/    Axios client, one module per endpoint, IndexedDB cache, ZIP client, file loading
  adapters/    raw API response -> domain model (the only code that knows response shapes)
  schemas/     Zod schemas: forms, requests, responses, cache entries, ZIP inputs
  workers/     zip.worker.ts (fflate) and its pure, unit-tested core
  context/     auth provider
  config/      validated environment configuration
  constants/ lib/ utils/ demo/ types/ test/
scripts/       mock-api.mjs (local mock API, development only)
docs/          API integration documentation, compliance report, original plan
```

Layering rules (enforced partly by `src/architecture.test.ts`): components never import Axios;
only `services/` knows URLs and headers; only `adapters/` knows response shapes; `fflate` is only
reachable from the worker.

## Testing

```bash
npm test
```

**38 test files, 319 tests** (Vitest + Testing Library + jsdom, IndexedDB via `fake-indexeddb`).
Roughly, by area:

| Area | What is covered |
|---|---|
| Auth | OTP request and verification flows, fail-closed token adapter, session persistence, 401 handling |
| Upload | Zod rules (type, size, magic bytes, empty file), request building, optimistic apply and precise rollback, concurrency, duplicate guard, form behaviour |
| Search | Request building and chunk splitting, concurrent page fetching, pagination maths, URL state, adapters, resilience |
| Preview / download / ZIP | File-type sniffing, source resolution, download errors, ZIP core, worker client (errors, stalls, cancellation) and the worker entry |
| Virtualisation | 1,000-row table windows to a few dozen DOM rows, ARIA row counts, selection |
| Offline cache | TTL, versioning, owner scoping, pruning, corrupted entries, fallback only on network/timeout errors, refetch on reconnect |
| Configuration and architecture | Environment validation, layering rules |

Also run `npx tsc -b` and `npm run lint`; both are clean.

> **Known test-runner flake:** the first run after files change sometimes aborts at start-up with
> "Vitest failed to find the runner" or "reading 'config'", before any test runs. It is not a test
> failure; running `npm test` again passes. If it persists, delete `node_modules/.vite`.

**Manual end-to-end checklist** (use [the mock API](#try-it-without-a-registered-number-local-mock-api)):

1. Sign in: a wrong number and a wrong OTP show errors; `9000000000` / `123456` signs in and returns you to the page you asked for.
2. Upload: try a renamed `.txt` as `.pdf`, an `.exe`, an 11 MB file and an empty file (each is rejected with its own message); then upload a real PDF with an existing and a new tag.
3. Search: filter by category, tag and text; page forward and jump to the last page; try a page beyond the end.
4. Open `/search?size=1000`: scroll the whole list; only a few dozen rows exist in the DOM.
5. Preview a PDF and an image (use Next/Previous); download one file; select rows and *Download N as ZIP*, then open the archive.
6. `__ctl?failUpload=1`, then upload: the Syncing row disappears and an error with Retry appears.
7. Run a search, then `__ctl?down=1` and reload: the saved results appear with the "server could not be reached" banner; `__ctl?down=0` and *Try again now* refreshes them.
8. Resize to 390 px wide: no horizontal scrolling, navigation moves into a drawer.

## Deployment (Vercel)

`vercel.json` is committed and does three things:

- **SPA routing:** `rewrites` send every path that is not a built asset to `/index.html`, so a refresh
  on `/search?page=2` does not 404. Real files (assets, favicon) are served first by Vercel; the
  pattern excludes `/assets/`, so a missing chunk returns a real 404 instead of HTML.
- **Security headers:** a Content-Security-Policy (`script-src 'self'`; workers from `self`/`blob:`;
  PDF/image previews from `blob:`; API and file hosts over `https:` only; no framing), plus
  `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy`.
- **Caching:** hashed files in `/assets/` are cached for a year (`immutable`); `index.html` is not.

**Steps**

1. Push the repository to GitHub.
2. In Vercel choose **Add New → Project** and import the repository. Framework preset **Vite**,
   build command `npm run build`, output directory `dist` (all already in `vercel.json`).
3. Under **Settings → Environment Variables** add at least `VITE_API_BASE_URL`
   (`https://apis.allsoft.co/api/documentManagement`) for *Production* and *Preview*, plus
   `VITE_VALIDATE_OTP_TOKEN_PATH` once the real `validateOTP` response is known (and the
   `VITE_SEARCH_*` keys for real file access). **Redeploy after changing a variable**: `VITE_*`
   values are baked in at build time.
4. Deploy. With the CLI: `npm i -g vercel`, `vercel login`, `vercel` (preview), `vercel --prod`.
5. Smoke-test the production URL: open `/search` directly while signed out (you should land on
   `/login`), sign in, refresh on `/upload`, and check the browser console for CSP errors.

If the file host used by the real search results is not HTTPS, or needs a different origin policy,
adjust `connect-src`, `img-src` and `frame-src` in `vercel.json`.

## Security

- No secrets are committed: `.env` and `.env.*` are git-ignored (only `.env.example` and the
  secret-free `.env.mock` are tracked). No LLM or other API key exists in the code or the bundle.
- The token is stored in `localStorage` (readable by any script on the origin), mitigated by the strict
  CSP and by never rendering untrusted HTML. SVG and HTML files are never previewed.
- File content is verified by magic bytes before upload and before preview; only PDFs and raster images
  render inline; file URLs must be `http(s)`.
- Error details shown to users contain response *structure* only, never values.
- `npm audit --omit=dev`: 0 known vulnerabilities at the time of writing.

## Known backend API limitations

The supplied Postman collection has only five endpoints. These gaps shape the app; each is handled
explicitly rather than faked.

| Gap | Consequence |
|---|---|
| **`validateOTP` success body never observed** (needs a registered number) | Sign-in fails closed until `VITE_VALIDATE_OTP_TOKEN_PATH` is set from a real response |
| **No delete endpoint** | Delete is not implemented, and nothing pretends to delete. The optimistic pattern is applied to upload and tags; a delete mutation can reuse it if an endpoint appears |
| **No download / file endpoint; search response never observed** | Preview, download and ZIP work from a file URL taken from a search row, whose field name is unknown. Set `VITE_SEARCH_FILE_URL_KEY` once known. Until then rows have no file, the buttons say so, and a **labelled demo-files** option stands in for real files |
| **No create/edit-tag endpoint** | Tags are created implicitly by `saveDocumentEntry`; "tag changes" are optimistic suggestion updates only |
| **No master-data endpoint** for names/departments | The second dropdown is static, configurable sample data |
| **No user-creation endpoint** | `/admin/users` is a static form, as the brief asks |
| **Unknown server limits** (max `length`, file size, tag limits) | Pages above 100 rows are fetched as several requests of at most 100; client limits are conservative conveniences |
| **Offline uploads** | Not queued; they fail with a retryable entry |

How to finish the integration once you can sign in: open `/search`, expand **Developer: response
structure** under the table (development builds), and send me the keys; then set
`VITE_VALIDATE_OTP_TOKEN_PATH`, `VITE_SEARCH_FILE_URL_KEY` (and the name/id keys). Details and the
capture protocol are in the API documentation, sections 7 and 10–15.
