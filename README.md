# Document Management System (DMS) — Frontend

React + TypeScript front end for the Allsoft Document Management System assignment. Users sign in
with a mobile OTP, upload and tag documents, search and filter them, preview PDFs and images, and
download files individually or as a ZIP. It also covers the mandatory advanced requirements:
optimistic updates with rollback, a virtualised result list, ZIP generation in a Web Worker,
runtime schema validation, and an offline cache.

| | |
|---|---|
| GitHub repository | https://github.com/Vidyashankar5077/dms |
| Live deployment (Vercel) | https://dms-nine-iota.vercel.app |

> **Verified against the real API (2026-12-16).** With a registered mobile number, the OTP login,
> tag suggestions, search (category, tags, dates, paging) and the stored files were checked against
> `apis.allsoft.co`. Three findings changed the code: tags come back as `{ id, label }`, the search
> date filters need `YYYY-MM-DD`, and files live on S3 without CORS, so they are read through a
> same-origin proxy (`/file-proxy`). The verified token location and row keys are built-in defaults,
> so only `VITE_API_BASE_URL` has to be configured.
>
> **There is no Delete endpoint** (nor download, nor tag edit) in the Postman collection, so delete is
> not implemented. A fake one would be misleading, so there is none.
>
> To try everything without a registered number, use the clearly labelled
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
9. [AI bonus features](#ai-bonus-features)
10. [Testing](#testing)
11. [Deployment (Vercel)](#deployment-vercel)
12. [Security](#security)
13. [Known backend API limitations](#known-backend-api-limitations)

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
| AI bonus | chrono-node (dates), Tesseract.js + pdf.js (OCR, in the browser), optional Groq through a Vercel Function |
| Tests | Vitest 5, Testing Library, jsdom, `fake-indexeddb` |
| Lint | oxlint |

## Installation

Requirements: **Node.js 22.13 or newer** (Vitest and Vite require it) and npm.

```bash
git clone https://github.com/Vidyashankar5077/dms.git
cd dms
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
| `VITE_VALIDATE_OTP_TOKEN_PATH` | no | `data.token` (verified) | Dot path to the token in the `validateOTP` success body. Change only for a different backend |
| `VITE_SEARCH_FILE_URL_KEY` | no | `file_url` (verified) | Field of a search row that holds the file URL |
| `VITE_SEARCH_ID_KEY` | no | `document_id` (verified) | Field holding the document id |
| `VITE_SEARCH_FILE_NAME_KEY` | no | unset | Field holding the file name. The real rows have none, so leave it unset: the name is taken from the file URL |
| `VITE_FILE_BASE_URL` | no | unset | Origin used to resolve relative file URLs. Not needed for the real API (its file URLs are absolute) |
| `VITE_DEMO_FILES` | no | `true` | `false` hides the labelled demo-files option on the search page |
| `VITE_MAX_UPLOAD_MB` | no | `10` | Client-side upload size cap (the server's limit is unknown) |
| `VITE_MINOR_HEADS_PERSONAL` | no | John, Tom, Emily, Sophia, Michael | Names offered for *Personal* (comma-separated) |
| `VITE_MINOR_HEADS_PROFESSIONAL` | no | Accounts, HR, IT, Finance, Legal, Operations | Departments offered for *Professional* |
| `VITE_NL_SEARCH_LLM` | no | `false` | `true` shows an opt-in **Use AI to interpret** switch on the search page (needs the server function below) |

**Server-side only (set in Vercel, never with a `VITE_` prefix):**

| Variable | Required | Purpose |
|---|---|---|
| `GROQ_API_KEY` | only for AI mode | Read by `api/nl-search.ts` on the server. Never bundled, never sent to the browser |
| `GROQ_MODEL` | no (default `openai/gpt-oss-120b`) | Override if Groq retires the default model |

The API has no master-data endpoint, so the second dropdown (names/departments) is static,
configurable sample data.

## Development commands

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server against the API in `.env` (copies the OCR engine into `public/ocr` first) |
| `npm run dev:mock` | Dev server against the local mock API (`.env.mock`) |
| `npm run mock:api` | Start the local mock API |
| `npm run copy:ocr` | Copy the OCR engine files from `node_modules` into `public/ocr` (runs automatically before `dev` and `build`) |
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
`token` header on every later request. The session is kept in `localStorage` (`dms.session`), so it
survives reloads, new tabs and browser restarts, and **it ends only when the user signs out** (in any
tab, which clears in-memory data and the offline cache). If the server rejects the token (HTTP 401,
for example after it expires on the server), the user stays signed in and sees a banner and a toast
with **Sign in again**. Protected routes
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
skeletons, empty and error states. **Newest upload first:** the API lists documents oldest-first and has
no sort option, so each page is read from the end of the result set (one one-row request learns the
total, then the page is fetched and reversed; rows are also ordered by the server's `upload_time`). A new
upload therefore appears at the top of page 1, and the last page holds the oldest documents. The dashboard's
"recent documents" and "Download all" use the same order.

**Preview and download.** A preview dialog with Previous/Next shows PDFs (drawn page by page with pdf.js at the width of the screen, with zoom, so it fits a phone too) and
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

**Optional AI features (PDF section 7).** Both are opt-in, both keep the user in control, and neither
needs a key in the browser. Details in [AI bonus features](#ai-bonus-features).

**Other.** Responsive layout (collapsible sidebar and drawer on mobile, tables collapse columns by
breakpoint, no horizontal scrolling down to 320 px), keyboard and screen-reader support (labels,
`aria-live` toasts, focus management in dialogs), loading/empty/error states throughout.

## API integration

Base URL: `VITE_API_BASE_URL`. All five endpoints are `POST`, authenticated with the **`token`**
header (not `Authorization`).

| Endpoint | Used for | Request | Verified against the live API |
|---|---|---|---|
| `/generateOTP` | request an OTP | `{ mobile_number }` | ✅ `{ status: true, data: "OTP Sent on SMS and WhatsApp" }` |
| `/validateOTP` | verify OTP, receive token | `{ mobile_number, otp }` | ✅ `{ status: true, data: { token, user_id, user_name, roles: [...] } }` |
| `/saveDocumentEntry` | upload | multipart: `file` + `data` (JSON **string**: `major_head`, `minor_head`, `document_date` `DD-MM-YYYY`, `document_remarks`, `tags: [{tag_name}]`, `user_id`) | ⚠️ not sent to the real API (it would add a document that cannot be deleted); request built as in the Postman collection |
| `/searchDocumentEntry` | search | `major_head`, `minor_head`, `from_date`, `to_date` (**`YYYY-MM-DD`**), `tags: [{tag_name}]`, `uploaded_by`, `start`, `length`, `filterId`, `search: { value }` | ✅ `{ status, data: [row], recordsTotal, recordsFiltered }`; filters and paging checked, `length` 1000 accepted |
| `/documentTags` | tag suggestions | `{ term }` | ✅ `{ status: true, data: [{ id, label }] }` |

A real search row: `document_id`, `major_head`, `minor_head`, `file_url`, `document_date`
(`2024-02-01T00:00:00`), `document_remarks`, `upload_time`, `uploaded_by` (a name),
`total_count`. Rows carry **no tags and no file name**.

**Files.** `file_url` is a pre-signed Amazon S3 URL that **expires after 30 minutes** and comes
from a bucket that sends **no CORS headers**, so the browser may not read it from another origin.
URLs on that bucket are therefore rewritten to `/file-proxy/…` on the app's own origin, which
`vercel.json` (production) and `vite.config.ts` (`dev` and `preview`) forward to S3 with the
signature unchanged. Only links handed out by the API work, and only until they expire; an expired
link gives HTTP 403, and the app asks you to search again. Host and prefix:
`src/constants/fileProxy.ts`.

Behaviour that **was** verified against the live API: failures are HTTP 200 with
`{ "status": false, "data" | "message": … }` (unknown OTP number, wrong OTP); a missing or invalid
token gives HTTP 401 `{ "message": "Un-Authorized Request.", "status": false }`; CORS allows any
origin and the headers `token, content-type` (so a Vercel-hosted app can call it directly). The
client never sets `Content-Type` for multipart uploads (the browser adds the boundary).

Every response passes through an adapter (`src/adapters/`) and a Zod schema (`src/schemas/api/`)
before the UI sees it. Adapters are the only place that knows response shapes, which is what makes
the unobserved ones a configuration change rather than a rewrite. Full details, assumptions
register and error matrix: [`docs/API_INTEGRATION_DOCUMENTATION.md`](docs/API_INTEGRATION_DOCUMENTATION.md).

### Postman collection

[`postman/`](postman/) holds a shareable Postman collection of the five endpoints, with production
and local-mock environments. **Validate OTP** saves the token into `{{token}}` automatically, the
document requests send it in the `token` header, an *Error cases* folder shows how the API reports
failures, and every request has tests. Import and run instructions: [`postman/README.md`](postman/README.md).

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
api/           nl-search.ts: Vercel Function for the optional Groq mode (server-side key)
public/ocr/    OCR engine files copied from node_modules (git-ignored, generated)
scripts/       mock-api.mjs (local mock API), copy-ocr-assets.mjs
docs/          API integration documentation, compliance report, original plan
```

Layering rules (enforced partly by `src/architecture.test.ts`): components never import Axios;
only `services/` knows URLs and headers; only `adapters/` knows response shapes; `fflate` is only
reachable from the worker; Tesseract.js, pdf.js and chrono-node are only ever loaded on demand; no LLM key or host appears in browser code.

## AI bonus features

### 7.1 Natural-language search

An **Ask in plain words** box sits above the filters on `/search`. A sentence such as *"Find HR files
uploaded last week"* becomes the same structured filters the form uses (category, name/department,
tags, from/to date, free text), which are applied to the URL and run through the existing
`/searchDocumentEntry` request. The page then shows **what was understood** as chips, so nothing is
hidden.

- **Built-in parser (default, no network).** Dates are parsed with **chrono-node**, loaded on demand
  (day-first, so `05/01/2026` is 5 January). Ranges chrono does not model are handled explicitly:
  *last week* is the previous Monday to Sunday, *past 3 months* and *last 10 days* are rolling windows,
  *before/after* exclude the named day, *until/by/since* include it, a month or year alone means the
  whole period. Departments and names are matched only against the known lists; `#tags` and
  *"tagged x"* become tags; leftover meaningful words become a visible text search.
- **Optional Groq mode.** With `VITE_NL_SEARCH_LLM=true` the AI Search panel asks the server
  (`GET /api/nl-search`, which returns only whether a key is configured) and shows **AI model
  available** only if it is; otherwise it says **AI model unavailable** and why. When available, the
  **Use AI to interpret** switch is on by default and can be turned off. The sentence goes to the same-origin Vercel Function `api/nl-search.ts`, which
  holds `GROQ_API_KEY` and calls Groq. The function requires JSON, same-origin requests and a session
  token header, limits body size and rate (20 requests a minute per client on each instance), puts the
  sentence only in the user message, and returns only validated filters. The browser validates the
  answer again and drops anything that is not a known category/name or a real date. If the function is
  missing, unconfigured, busy or returns nonsense, the built-in parser answers and a note says so.
  **Documents, tags and file contents are never sent**: only the sentence, today's date and the list of
  names/departments.
- **Date caveat.** The API filters by *document date* only; it has no upload-date filter. "Uploaded
  last week" is therefore matched against the document date, and the page says so.
- **Multiple tags.** Whether the API matches *any* or *all* of several tags is unknown, so a note appears when a
  sentence names more than one.

**Enabling AI mode on Vercel:** add `GROQ_API_KEY` (and optionally `GROQ_MODEL`) under *Settings →
Environment Variables*, add `VITE_NL_SEARCH_LLM=true`, redeploy. Never prefix the key with `VITE_`.
**Locally:** `vite dev` serves `api/nl-search.ts` itself (a dev-only plugin in `vite.config.ts`). Put
`GROQ_API_KEY=...` in `.env.local` (git-ignored; read only by the dev server's Node process, never
bundled) and keep `VITE_NL_SEARCH_LLM=true`; restart `npm run dev` after changing env files.

### 7.2 Auto-tagging with OCR

On `/upload`, once a file is chosen, a **Suggested tags** panel offers **Suggest tags**. It is
button-triggered rather than automatic because the first run downloads about 5 MB of recognition data.

- **Images** are decoded, scaled to at most 3,000 px, flattened onto white and recognised by
  **Tesseract.js** running in its own Web Worker.
- **PDFs:** the embedded text layer is read first (instant, exact). A PDF with no text (a scan) has its
  first 3 pages rendered to a canvas with **pdf.js** and recognised the same way.
- **Everything runs in the browser.** The engine, WebAssembly core and English language data are served
  from this site (`/ocr/…`, copied from `node_modules` by `scripts/copy-ocr-assets.mjs`; the folder is
  git-ignored). No CDN, no third-party request, and the file never leaves the device. The production
  CSP allows this with one addition, `'wasm-unsafe-eval'`, which permits WebAssembly but not `eval`.
- **Suggestions** come from document-type wording (invoice, contract, payslip, …), frequent words and
  heading words, ignoring stop-words, numbers and low-confidence recognition noise.
- **You decide.** Each suggestion has **Add** and **Dismiss**, plus **Add all** and **Dismiss all**.
  Accepted tags join the form's tag field; **nothing is saved until you press Upload**, and a tag
  you did not accept is never sent. A tag already on the form is never suggested again, the 20-tag
  limit is respected, and **Show recognised text** lets you see what was read.
- **States:** progress with Cancel while running; an error with **Try again** if the engine cannot start
  or the PDF cannot be read; a message when a file is too large (over 20 MB) or contains no readable
  text.
- **Limits:** English text only; only the first 3 pages of a scanned PDF are read; handwriting and
  low-resolution photos recognise poorly; the suggestion rules are heuristics, not understanding.
  This is real OCR, not a simulation.

## Testing

```bash
npm test
```

**54 test files, 564 tests** (Vitest + Testing Library + jsdom, IndexedDB via `fake-indexeddb`).
Roughly, by area:

| Area | What is covered |
|---|---|
| Auth | OTP request and verification flows, token adapter on the real response shape, session persistence, 401 keeps the user signed in and offers "Sign in again" |
| Upload | Zod rules (type, size, magic bytes, empty file), request building, optimistic apply and precise rollback, concurrency, duplicate guard, form behaviour |
| Search | Request building and chunk splitting, concurrent page fetching, pagination maths, URL state, adapters, resilience |
| Preview / download / ZIP | File-type sniffing, source resolution, download errors, ZIP core, worker client (errors, stalls, cancellation) and the worker entry |
| Virtualisation | 1,000-row table windows to a few dozen DOM rows, ARIA row counts, selection |
| Offline cache | TTL, versioning, owner scoping, pruning, corrupted entries, fallback only on network/timeout errors, refetch on reconnect |
| Natural-language search | Date and range parsing (fixed clock), heads, tags, text, caps; the Vercel Function (access control, rate limit, upstream failures, model output distrust, key never leaked); the AI client and its fallbacks; the search box states |
| OCR and auto-tagging | Tag-suggestion rules; the OCR client (guards, image and PDF paths, cancel, engine failure) with Tesseract.js and pdf.js mocked; the suggestions panel (accept, dismiss, limits, empty, error) |
| Configuration and architecture | Environment validation, layering rules, and that Tesseract.js, pdf.js and chrono-node are loaded only on demand and no LLM key exists in browser code |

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
9. Search page: click *Find HR files uploaded last week* (the URL gains `minor=HR` and last Monday–Sunday dates); try a sentence with no filters ("find me the documents please") and see the empty message.
10. Upload page: attach an image containing text, press *Suggest tags*, add one tag and dismiss another, then upload: only the added tag is sent.

## Deployment (Vercel)

`vercel.json` is committed and does three things:

- **SPA routing:** `rewrites` send every path that is not a built asset to `/index.html`, so a refresh
  on `/search?page=2` does not 404. Real files (assets, favicon) are served first by Vercel; the
  pattern excludes `/assets/`, so a missing chunk returns a real 404 instead of HTML.
- **Security headers:** a Content-Security-Policy (`script-src 'self'`; workers from `self`/`blob:`;
  PDF/image previews from `blob:`; API and file hosts over `https:` only; no framing), plus
  `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy`.
- **Caching:** hashed files in `/assets/` are cached for a year (`immutable`); `index.html` is not;
  the OCR files in `/ocr/` are cached for a day (they are not content-hashed).
- **File proxy:** `/file-proxy/*` is rewritten to the document bucket on S3, so previews, downloads
  and the ZIP worker read files from the app's own origin (the bucket sends no CORS headers).
- **Bonus features:** `/api/` and `/ocr/` are excluded from the SPA rewrite, so `api/nl-search.ts`
  deploys as a Vercel Function and a missing OCR file returns a real 404. The CSP allows
  `'wasm-unsafe-eval'` for the OCR engine's WebAssembly.

**Steps**

1. Push the repository to GitHub.
2. In Vercel choose **Add New → Project** and import the repository. Framework preset **Vite**,
   build command `npm run build`, output directory `dist` (all already in `vercel.json`).
3. Under **Settings → Environment Variables** add at least `VITE_API_BASE_URL`
   (`https://apis.allsoft.co/api/documentManagement`) for *Production* and *Preview*. The token
   location and row keys default to the verified values, so nothing else is required.
   **Redeploy after changing a variable**: `VITE_*` values are baked in at build time.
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
- **LLM key:** `GROQ_API_KEY` exists only in the server environment and is read only by `api/nl-search.ts`;
  a test fails the build if a Groq key name or host appears in `src/`. The function accepts same-origin
  JSON only, bounds request size and rate, treats the sentence as data, and returns only validated
  filters (it never echoes upstream text). OCR is local: the file is not uploaded for analysis.
- `npm audit --omit=dev`: 0 known vulnerabilities at the time of writing.

## Known backend API limitations

The supplied Postman collection has only five endpoints. These gaps shape the app; each is handled
explicitly rather than faked.

| Gap | Consequence |
|---|---|
| **Sign-in token location** is not documented | Verified as `data.token` and built in as the default. If a reply ever lacks the token, sign-in stops with a clear message (request a new OTP) and the masked response structure |
| **No delete endpoint** | Delete is not implemented, and nothing pretends to delete. The optimistic pattern is applied to upload and tags; a delete mutation can reuse it if an endpoint appears |
| **No download / file endpoint; files on S3 without CORS** | Preview, download and ZIP use the row's `file_url`, read through the same-origin `/file-proxy`. Links expire 30 minutes after the search. If a row has no file URL, a **labelled demo-files** option stands in |
| **Search rows have no tags and no file name** | The Tags column stays empty for real results (tag *filtering* works); the file name is taken from the file URL |
| **No create/edit-tag endpoint** | Tags are created implicitly by `saveDocumentEntry`; "tag changes" are optimistic suggestion updates only |
| **No master-data endpoint** for names/departments | The second dropdown is static, configurable sample data |
| **No user-creation endpoint** | `/admin/users` is a static form, as the brief asks |
| **Unknown server limits** (file size, tag limits) | `length` 1000 was accepted, but pages above 100 rows are still fetched as several requests of at most 100; client limits are conservative conveniences |
| **`user_id` for uploads** | The app sends the `user_id` returned by `validateOTP` (the mobile number only for sessions saved before it was kept). Real rows show a name in `uploaded_by`; that the server accepts this value on a real upload is not yet confirmed |
| **Offline uploads** | Not queued; they fail with a retryable entry |
| **Server rate limit** (5 calls a second, 200 an hour; HTTP 503) | The app sends at most 4 a second per tab, never retries by itself and reuses dashboard figures for 5 minutes. The hourly limit cannot be lifted from the frontend; once it is reached, pages show "not accepting requests" until it resets |

The real response formats and how they were checked are in the API documentation, section 17.
