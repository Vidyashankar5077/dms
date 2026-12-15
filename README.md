# Document Management System (DMS) — Frontend

React + TypeScript frontend for the Allsoft Document Management System assignment.
Users sign in with a mobile OTP, upload and tag documents, search and filter them,
preview PDFs and images, and download files individually or as a ZIP.

> **Status: Phase 5 (preview and download).** Layout, routing, design system, OTP login flow,
> protected routes, document upload, document search, preview, download and ZIP are built, and the
> static admin demo is in place. Preview/download/ZIP work end to end from a **file URL in a search
> row**, but the API has no download endpoint and the search response has not been observed, so
> that URL is not mapped yet (see "Preview, download and ZIP"). The advanced features of Phase 6 are
> not yet built.
> **Known blocker:** the shape of the `validateOTP` success response has not been verified, so
> sign-in intentionally fails closed until `VALIDATE_OTP_TOKEN_PATH` in
> `src/adapters/authAdapters.ts` is set from a real response (see the API documentation, A-1).
> The full plan is in [`docs/PROJECT_IMPLEMENTATION_PLAN.md`](docs/PROJECT_IMPLEMENTATION_PLAN.md);
> API facts, unknowns and assumptions are in [`docs/API_INTEGRATION_DOCUMENTATION.md`](docs/API_INTEGRATION_DOCUMENTATION.md).

## Tech stack

React, TypeScript (strict), Vite, Tailwind CSS v4, shadcn/ui (Radix), React Router,
Axios, TanStack Query, React Hook Form, Zod, date-fns, Lucide.
Planned for later phases: `@tanstack/react-virtual`, `fflate` (Web Worker), `idb`.

## Getting started

Requirements: Node.js 20+ and npm.

```bash
npm install
cp .env.example .env     # then adjust if needed
npm run dev              # http://localhost:5173
```

### Environment variables

| Variable | Description |
|---|---|
| `VITE_API_BASE_URL` | Base URL of the document management API (required, validated at startup with Zod). |

The app throws a descriptive error on start-up if this variable is missing or not a valid URL.
Never put secrets in `VITE_*` variables: they are bundled into the client.

### Optional environment variables

| Variable | Default | Purpose |
|---|---|---|
| `VITE_MAX_UPLOAD_MB` | `10` | Client-side upload size cap (the server limit is unknown). |
| `VITE_MINOR_HEADS_PERSONAL` | John, Tom, Emily, Sophia, Michael | Sample names for the Personal category (comma-separated). |
| `VITE_MINOR_HEADS_PROFESSIONAL` | Accounts, HR, IT, Finance, Legal, Operations | Sample departments for the Professional category (comma-separated). |

The API has no endpoint for category master data, so Minor Head lists are static, configurable sample data.

### Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check (`tsc -b`) and create a production build in `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Lint with oxlint |
| `npm test` | Run unit tests once (Vitest) |
| `npm run test:watch` | Run unit tests in watch mode |

## Authentication

- Login is a two-step mobile OTP flow (`/generateOTP`, then `/validateOTP`).
- The token is sent on every request in the **`token`** header (not `Authorization`), added by an Axios
  request interceptor in `src/services/apiClient.ts`.
- The session (token and mobile number) is stored in `localStorage` under `dms.session`.
  This survives reloads but is readable by any script on the origin, so XSS would expose it.
- The backend reports business errors as HTTP 200 with `{ "status": false, ... }`; the response
  interceptor converts these (and 401s, network errors, timeouts and 5xx) into a typed `ApiError`.
- A 401 on an authenticated request ends the session and returns the user to the login screen.
- Routes under `/` require a session; `/login` is for signed-out users only.
- `/admin/users` is a **frontend demonstration only**: the API has no user endpoints.

## Document upload

- Fields: document date, category (Personal/Professional), dependent name/department, tags, remarks and one file.
- Tags: type to search existing tags (debounced `POST /documentTags`) or create new ones; new tags are saved by the backend as part of the upload.
- File: drag and drop or browse. PDF and images only; type, size **and file content** (magic bytes) are checked, so a renamed file is rejected.
- Upload sends `multipart/form-data` (`file` + a JSON-string `data` field) to `POST /saveDocumentEntry` with the `token` header, is **optimistic**: the upload appears at once under *Recent uploads* (and as a "Syncing" row in cached search results), the form is freed for the next document, and a failure rolls everything back and offers Retry / Edit again. Progress, cancel and duplicate-file protection are built in. See *Performance and resilience* below.
- Settling (success or failure) invalidates the `documents` and `tags` query caches.

## Document search

- Filters: free-text search, category, name/department, tags (debounced autocomplete), from/to date. All optional; empty means no filter.
- `POST /searchDocumentEntry` is called on load (all documents) and on every Search, page or page-size change. `start` is a row offset: page 3 at 25 rows is `start: 50, length: 25`.
- **State lives in the URL** (`/search?q=…&major=…&minor=…&tag=…&from=…&to=…&page=…&size=…`), so refresh, back/forward and shared links restore the same results. Invalid or hand-edited values fall back to defaults.
- Loading skeletons, empty (no matches / no documents / page past the end) and error states with retry. The previous page stays visible, dimmed, while the next one loads.
- Row selection (per page; cleared when the page or filters change); selected rows feed the ZIP button.
- Page sizes go up to 1,000; large pages are windowed (virtualised), see below.
- **The response layout is unverified.** `src/adapters/searchAdapters.ts` is the only place that knows it; unrecognised layouts fail closed with the masked structure. Ids, file names and file URLs are not mapped yet. In development, a collapsible panel under the table lists response fields the adapter did not use. See API doc §12.

## Preview, download and ZIP

**There is no download or preview endpoint in the API.** Everything below reads a **file URL taken from the search row**, and that field's name is unknown (the search response has not been observed). Nothing is guessed: until a field is named, rows have no file and the buttons are disabled with an explanation.

- **Turn it on:** set `VITE_SEARCH_FILE_URL_KEY` in `.env` to the response field holding the file URL (optionally `VITE_SEARCH_FILE_NAME_KEY`, `VITE_SEARCH_ID_KEY`, and `VITE_FILE_BASE_URL` if the URLs are relative). No code change. Only `http(s)` URLs are accepted.
- **Preview:** modal with Previous/Next across the page. PDFs use the browser's own PDF viewer, images an `<img>`; anything else shows an "unsupported type" message with a download option. The type is decided from the file's **bytes**, never from its name or the server's Content-Type; SVG and HTML are never rendered.
- **Download:** fetched with a plain `GET` (no cookies, no `token` header: whether the file host wants it is unverified) and saved through a blob link, which works cross-origin. A blocked or failed read gives a specific message (not found / refused / unreachable or CORS) plus an "Open file" fallback.
- **ZIP:** "Download all as ZIP" gathers **every** matching result (all pages, capped at 5,000); with rows selected it zips just those. A confirmation appears above 200 files. The archive is built by **fflate inside a native Web Worker** (`src/workers/zip.worker.ts`): files are fetched in the worker, so nothing heavy runs on the page. Progress, cancel, per-file failure reporting and duplicate-name handling are built in. Archives are assembled in memory, so one ZIP is limited to 1 GB.
- **Demo files (labelled fallback):** while rows have no file location, a **Use demo files** button replaces them with PDFs/PNGs/CSVs generated in the browser (`src/demo/`). They are plainly marked as stand-ins in the table banner, the preview, the ZIP summary and every toast; they are not your documents. Hide the option with `VITE_DEMO_FILES=false`; delete `src/demo/` to remove it.

## Performance and resilience

- **Optimistic uploads (TanStack Query `onMutate` / `onError` / `onSettled`).** `onMutate` snapshots and edits the cached search and tag-suggestion data, `onError` restores precisely what this upload changed (leaving other updates alone), `onSettled` refetches. Several uploads can run at once. **Delete is not implemented**: the backend has no delete endpoint, so there is nothing real to call (and no fake one). Tags can only be created as part of an upload (there is no tag-edit endpoint), so "tag changes" are the optimistic suggestion updates.
- **Virtualised results** (`@tanstack/react-virtual`). Above 50 rows only the visible rows (plus 8 overscan) are in the DOM; 1,000 rows in a page stay at about 20 DOM rows. The table is an ARIA table (`role=table/row/cell`, `aria-rowcount`, `aria-rowindex`) inside a keyboard-focusable scroll region with a sticky header. A page of up to 1,000 rows is fetched as several requests of at most 100 (the server's real maximum `length` is unknown), 4 at a time, failing as a whole.
- **ZIP in a Web Worker** (fflate): inputs are Zod-validated before the worker starts; worker construction errors, `error`/`messageerror`, a stall watchdog (90 s without progress) and out-of-memory conditions all surface as typed errors.
- **Runtime validation (Zod):** forms, request payloads (before sending) and **every API response**. An unrecognised response fails closed with an `unexpected-response` error showing only the masked structure (keys and types, never values).
- **Offline cache (IndexedDB via `idb`):** each successful search page is saved (`dms-offline` / `searchPages`). If a later search fails because the network is down or the request timed out, the saved copy is shown with a banner ("You are offline" or "The server could not be reached", plus when it was saved), and a header "Offline" pill appears while the browser reports no connection. Saved results refresh automatically when connectivity returns, and every 30 s while the server is unreachable. Business, server (5xx) and malformed-response errors are **not** masked by the cache. Entries expire after 24 h, are versioned (`CACHE_SCHEMA_VERSION`; a mismatch discards them), are scoped to the signed-in mobile number, are re-validated on read, capped at 30 pages, and are wiped on sign-out. Uploads are **not** queued offline.

## Project structure

```
src/
  components/  ui (shadcn) · common · layout · upload · search · documents
  pages/       route-level screens
  routes/      router configuration
  services/    Axios client, error normalisation, auth service, session persistence
  adapters/    raw API response -> domain model (the only place that knows response shapes)
  context/     auth provider
  schemas/     Zod schemas for forms, session and API requests
  constants/   routes, navigation, static category data, accepted file types
  config/      validated environment configuration
  lib/ utils/ hooks/ context/ types/ workers/
```

In development only, `/ui-states` shows a gallery of the shared loading, empty and error states.

## Backend limitations

The supplied Postman collection contains only five endpoints (generate/validate OTP, save,
search, tags). There is **no** delete, download, user-creation or minor-head master-data
endpoint. See the API documentation for how each gap is handled.

## Deployment (Vercel)

`vercel.json` rewrites all routes to `index.html` so client-side routes survive a refresh.
Set `VITE_API_BASE_URL` in the Vercel project's environment variables.
