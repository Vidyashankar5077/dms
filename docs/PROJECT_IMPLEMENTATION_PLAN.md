> **Historical document.** This is the Phase 0 planning document, kept for traceability. The current status of every requirement is in [`ASSIGNMENT_COMPLIANCE.md`](ASSIGNMENT_COMPLIANCE.md) and the README.

# Project Implementation Plan — Allsoft DMS Frontend

Status (at the time of writing): Phase 0 complete.
Companion document: `API_INTEGRATION_DOCUMENTATION.md` (API facts, unknowns, assumptions).

---

## 1. Objective and scope

Build a React + TypeScript Document Management System frontend for the Allsoft assignment, deployed on Vercel, with incremental Git history.

**Mandatory:** PDF Sections 1–6. **Bonus:** Section 7, only after the mandatory scope is delivered.

---

## 2. Requirements traceability

| PDF § | Requirement | Phase | Feature / deliverable |
|---|---|---|---|
| 1.1–1.2 | Vite React-TS project, routing, components, services, GitHub | 1 | Scaffold, router, services layer, repo |
| 2.1–2.2 | OTP login, token passed on later requests | 2 | Login page, auth context, Axios interceptor |
| 2.3 | Static admin user-creation form (username, password) | 2 | `/admin/users` form, UI only |
| 3.1.1 | Date picker | 3 | Upload form |
| 3.1.2 | Personal / Professional dropdown (`major_head`) | 3 | Upload form |
| 3.1.3 | Dynamic minor-head dropdown (`minor_head`) | 3 | Static lists keyed by major head |
| 3.1.4 | Tag chips, reuse existing tags, auto-save new ones | 3 | `TagInput` plus `documentTags` autocomplete |
| 3.1.5 | Remarks text field | 3 | Upload form |
| 3.1.6 | Image and PDF only | 3 | Zod file schema plus the input `accept` attribute |
| 4.1.1–4.1.3 | Search by category, tags, from/to date | 4 | Search filters |
| 5.1 | Results with preview / download | 5 | Results table with row actions |
| 5.2 | Preview PDF and image, message for unsupported types | 5 | Preview dialog |
| 5.3 | Single download and ZIP of all | 5 (single, ZIP basic), 6 (ZIP in worker) | Download service, `zip.worker.ts` |
| 6.1 | Optimistic UI plus rollback | 6 (upload infra started in 3) | Mutations with `onMutate`/`onError`/`onSettled` |
| 6.2 | Virtualized 1,000+ results | 6 | `@tanstack/react-virtual` |
| 6.3 | ZIP generated in a Web Worker | 6 | `fflate` in a native worker |
| 6.4 | Zod validation | 1 (setup), then every phase | Request, form and response schemas |
| 6.5 | Offline cache (IndexedDB) | 6 | `idb` search cache plus offline banner |
| 7.1 | Natural-language search | 8 | `chrono-node` (+ optional Vercel Function LLM) |
| 7.2 | OCR / auto-tagging | 8 | Tesseract.js in a worker |
| Misc | Responsive, README, Vercel, incremental commits | 1 through 7 | `vercel.json`, README |

---

## 3. Known gaps that shape the plan

Full detail is in the API document. In summary:

1. **No Delete endpoint.** Optimistic update applies to upload and tags. Delete is documented as unavailable (not faked).
2. **No Download endpoint.** Download, preview and ZIP depend on a file URL in the search response, which is **unverified**. It is the top project risk.
3. **No minor-head API.** Static constants.
4. **No create-user endpoint.** UI only.
5. **Unknown response shapes** for `validateOTP` (success), `saveDocumentEntry`, `searchDocumentEntry` and `documentTags`. They are isolated behind adapters and resolved in Phase 2 using real samples.
6. **`user_id` semantics** and **date formats** for search are unconfirmed.

**Gate:** Phase 2 cannot finish, and Phases 3–5 cannot start, until real API samples are captured (API doc §7).

---

## 4. Architecture

### 4.1 Layers

```
┌───────────────────────────────────────────────────────────────┐
│ pages/            route-level composition only               │
├───────────────────────────────────────────────────────────────┤
│ components/       presentational + feature components        │
├───────────────────────────────────────────────────────────────┤
│ hooks/            TanStack Query hooks, form/logic hooks     │
├───────────────────────────────────────────────────────────────┤
│ services/         Axios client + one module per endpoint     │
│ adapters/         raw JSON → domain models (Zod-validated)   │
├───────────────────────────────────────────────────────────────┤
│ lib/ utils/       idb cache, zip client, date, file helpers  │
│ workers/          zip.worker.ts (fflate)                     │
└───────────────────────────────────────────────────────────────┘
```

Rules:
- Components never import Axios. They use hooks.
- Hooks never parse raw responses. Services plus adapters return domain types.
- Only `services/` knows the URL, header name and envelope quirks.
- Business logic that is not UI lives in `utils/`/`lib/` as pure, testable functions.

### 4.2 State management

| Concern | Tool |
|---|---|
| Server state (search, tags, uploads) | TanStack Query |
| Auth session | React Context + `localStorage` persistence |
| Form state | React Hook Form + Zod resolver |
| Search filters | URL search params (shareable, survives refresh) |
| Offline cache | IndexedDB via `idb` |
| UI state (dialogs, selection) | local component state |

### 4.3 Routing (React Router DOM)

| Path | Access | Page |
|---|---|---|
| `/login` | public (redirects to `/` if authenticated) | `LoginPage` |
| `/` | protected | `SearchPage` (dashboard and results) |
| `/upload` | protected | `UploadPage` |
| `/admin/users` | protected | `AdminUsersPage` |
| `*` | any | `NotFoundPage` |

A `ProtectedRoute` wrapper checks the session. An `AppLayout` provides the sidebar and header.

Open question: whether `/admin/users` is gated by a role. No role data exists, so by default any authenticated user can open it, and this is documented.

### 4.4 Authentication flow

1. The user enters a mobile number → `generateOTP`.
2. The user enters the OTP → `validateOTP` → the adapter extracts the token.
3. The token is stored (`localStorage`) and set in the auth context.
4. The Axios request interceptor adds the header `token: <token>`.
5. The response interceptor normalises `status:false` and 401 errors. A 401 triggers logout.

### 4.5 Upload flow with optimistic update

1. The form is validated by Zod (file type and size, date, heads, tags).
2. `onMutate`: cancel in-flight search queries, snapshot the cached lists, and insert a **pending** row into the cache.
3. `mutationFn`: build `FormData` (`file` plus JSON-string `data`) and `POST /saveDocumentEntry`.
4. `onError`: restore the snapshot and show an error toast with retry.
5. `onSettled`: invalidate the search and tags queries so server truth replaces the optimistic row.

Caveat: the optimistic row has no real id or URL, so it is rendered as "Uploading…" with actions disabled.

### 4.6 Search, pagination and caching

- Filters are held in URL params and mapped to `searchDocumentEntry` (`start = page × length`).
- Each successful response is written to IndexedDB keyed by a hash of the filters, with a timestamp. The cache keeps only the N most recent searches (default 20).
- If the request fails because of a network problem, the app reads the cache and shows a banner: "Offline — showing cached results from <time>".
- Cached results are **never** presented as live.

### 4.7 Virtualization

- `@tanstack/react-virtual` renders rows inside a fixed-height scroll container.
- With server pagination, "Load all" (or an "infinite scroll" mode) is needed for the 1,000+ case. The mode depends on the maximum `length` the API accepts (assumption A-17). If it is capped, results are fetched in chunks via `start` offsets.
- Verified with a generated 5,000-row dataset in the unit and dev harness only. The harness is never used as production data.

### 4.8 Preview and download

- Preview dialog: PDF via `<iframe>`/`<object>` on a Blob URL or the URL itself. Image via `<img>`. Anything else shows "Preview not supported for this file type", plus a download button.
- File type is determined from the MIME type if present, else the extension. Which of these the API supplies is ❓.
- Single download: `fetch` → Blob → `<a download>`. If CORS blocks `fetch`, fall back to a direct link (API doc §4.2, Scenario B).

### 4.9 ZIP in a Web Worker

- `zip.worker.ts` receives a list of `{name, url}` plus the headers, fetches each file (bounded concurrency), and builds the archive with `fflate`.
- Progress and error messages are posted back to the main thread. The ZIP is returned as a transferable `ArrayBuffer`.
- The main thread triggers the download and shows a progress indicator and a cancel button.
- Duplicate file names are de-duplicated (`name (1).pdf`). Failed files are reported and listed in a summary, not silently dropped.
- The worker entry is thin. The packing logic is a pure function so it can be unit-tested outside a worker.

### 4.10 Error, loading and empty states

Every data view has: skeleton (loading), empty (no data or no matches, with a clear-filters action), error (retry), and offline (cached) states. Errors follow the matrix in the API doc §8.

### 4.11 Design system

- Tailwind CSS and shadcn/ui with a single token set (CSS variables for colour, radius, spacing).
- Layout: collapsible sidebar (a drawer on mobile), a top header with a user menu, and a content area with a max width.
- Components needed: Button, Input, Label, Select, Popover plus Calendar (date picker), Dialog, AlertDialog, Table, Badge (chips), Skeleton, Sonner (toasts), Sheet, DropdownMenu, Tooltip, Form, Tabs (optional).
- No decorative gradients or animations beyond shadcn defaults. Visible focus rings, label–input association and `aria-live` toasts.

---

## 5. Proposed folder structure

The project is created as a sub-folder (pending your decision, see §11).

```
dms-frontend/
├─ public/
├─ src/
│  ├─ assets/
│  ├─ components/
│  │  ├─ ui/                 # shadcn generated primitives
│  │  ├─ common/             # PageHeader, EmptyState, ErrorState, ConfirmDialog,
│  │  │                      #   FileTypeIcon, OfflineBanner, Spinner
│  │  ├─ layout/             # AppLayout, Sidebar, Header, UserMenu, MobileNav
│  │  ├─ upload/             # UploadForm, FileDropzone, TagInput, MajorMinorSelect
│  │  ├─ search/             # SearchFilters, DateRangePicker, ResultsToolbar, Pagination
│  │  └─ documents/          # ResultsList (virtualized), DocumentRow, PreviewDialog,
│  │                         #   DownloadButton, ZipDownloadButton, ZipProgress
│  ├─ pages/                 # LoginPage, SearchPage, UploadPage, AdminUsersPage, NotFoundPage
│  ├─ routes/                # router.tsx, ProtectedRoute.tsx, PublicOnlyRoute.tsx
│  ├─ services/
│  │  ├─ apiClient.ts        # Axios instance, interceptors
│  │  ├─ authService.ts      # generateOTP, validateOTP
│  │  ├─ documentService.ts  # saveDocumentEntry, searchDocumentEntry
│  │  ├─ tagService.ts       # documentTags
│  │  ├─ fileService.ts      # fetch file blob, trigger download
│  │  └─ errors.ts           # ApiError and normalisation
│  ├─ adapters/              # validateOtpAdapter, searchAdapter, tagsAdapter, saveAdapter
│  ├─ hooks/                 # useAuth, useSendOtp, useVerifyOtp, useUploadDocument,
│  │                         #   useSearchDocuments, useTagSuggestions, useDebounce,
│  │                         #   useOnlineStatus, useZipDownload, useSearchParamsFilters
│  ├─ context/               # AuthContext.tsx
│  ├─ schemas/               # auth.ts, upload.ts, search.ts, api/*.ts (response schemas), admin.ts
│  ├─ types/                 # domain.ts, api.ts, env.d.ts
│  ├─ constants/             # heads.ts (static minor-head lists), fileTypes.ts, routes.ts
│  ├─ utils/                 # date.ts, file.ts, hash.ts, format.ts, uniqueName.ts
│  ├─ lib/                   # utils.ts (shadcn cn), queryClient.ts, offlineCache.ts, zipClient.ts
│  ├─ workers/               # zip.worker.ts, zipCore.ts (pure packing logic)
│  ├─ test/                  # setup.ts, msw handlers, fixtures, test-utils.tsx
│  ├─ App.tsx
│  ├─ main.tsx
│  └─ index.css
├─ api/                      # (Phase 8 only) Vercel Functions for the LLM bonus
├─ docs/                     # PROJECT_IMPLEMENTATION_PLAN.md, API_INTEGRATION_DOCUMENTATION.md
├─ .env.example
├─ .gitignore
├─ components.json           # shadcn config
├─ eslint.config.js
├─ index.html
├─ package.json
├─ tsconfig*.json
├─ vercel.json               # SPA rewrite
├─ vite.config.ts
└─ README.md
```

---

## 6. Dependency list

Versions are **not pinned in this plan**. In Phase 1, each is installed at its current stable release, checked for peer-dependency compatibility (React, Vite, Tailwind, shadcn), and the resolved versions are recorded in the README and lockfile.

**Runtime**

| Package | Purpose |
|---|---|
| `react`, `react-dom` | UI |
| `react-router-dom` | Routing |
| `axios` | HTTP client |
| `@tanstack/react-query` | Server state, optimistic updates |
| `react-hook-form`, `@hookform/resolvers` | Forms |
| `zod` | Runtime schemas |
| `@tanstack/react-virtual` | List virtualization |
| `fflate` | ZIP |
| `idb` | IndexedDB wrapper |
| `lucide-react` | Icons |
| `date-fns` | Date handling and formatting |
| `react-day-picker` | Calendar (a shadcn dependency) |
| `sonner` | Toasts (shadcn) |
| `clsx`, `tailwind-merge`, `class-variance-authority` | shadcn utilities |
| Radix UI packages | Installed by the shadcn CLI per component |

**Build / dev**

| Package | Purpose |
|---|---|
| `vite`, `@vitejs/plugin-react` | Build |
| `typescript`, `@types/*` | Types |
| `tailwindcss` plus its Vite plugin | Styling |
| `eslint`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh` | Lint (from the Vite template) |
| `prettier` (optional) | Formatting |

**Testing**

| Package | Purpose |
|---|---|
| `vitest`, `jsdom`, `@vitest/coverage-v8` | Unit/component runner |
| `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom` | Component tests |
| `msw` | API mocking in tests only (never in the production app) |
| `fake-indexeddb` | IndexedDB in tests |
| `@playwright/test` (optional, Phase 7) | End-to-end smoke tests |

**Bonus (Phase 8 only)**

| Package | Purpose |
|---|---|
| `chrono-node` | Natural-language dates |
| `tesseract.js` | OCR (loaded lazily, in a worker) |
| `@vercel/node` | Typings for Vercel Functions |

**Explicitly not used:** Next.js, Angular, Vue, Redux, Comlink (optional per the PDF; native worker messaging is enough), Dexie, JSZip.

**Environment variables**

| Name | Where | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | client | API base URL |
| `GROQ_API_KEY` / `GEMINI_API_KEY` | Vercel Function only (Phase 8, **never** `VITE_`-prefixed) | Optional LLM |

---

## 7. Phase-wise implementation plan

Each phase ends with: type-check, lint, production build, relevant tests, a summary, manual test steps, acceptance criteria and a recommended commit message. **No Git operations are performed by me.**

### Phase 1 — Project foundation
- Scaffold Vite React-TS; strict TS config; path alias `@/`.
- Tailwind and shadcn initialised; the base components installed.
- Router, `AppLayout` (sidebar, header, mobile drawer), placeholder pages, 404.
- Axios client skeleton (base URL from env, no token logic yet), QueryClient, toaster.
- `.env.example`, `.gitignore`, `vercel.json`, test tooling configured, README skeleton.
- **Acceptance:** `npm run dev` shows the shell; navigation works; `tsc`, `lint` and `build` pass; refresh on a deep route works with the rewrite config; no hardcoded API URL.
- **Commit:** `chore: scaffold React + TS project with Tailwind, shadcn and routing`

### Phase 2 — Authentication and Admin
- Zod schemas for the mobile number and OTP. Auth context, protected routes.
- Axios interceptors (token, `status:false` normalisation, 401 logout).
- Login UI (two steps, resend timer, loading and error states).
- Adapters for OTP responses, **built from real samples** (API doc §7).
- Admin user-creation form (username, password), UI only, clearly labelled.
- Probe `searchDocumentEntry` and `documentTags` with the token to capture real shapes for Phases 3–5.
- **Acceptance:** real login with a registered number; token persisted and sent as the `token` header; the 401 flow logs out; the admin form validates; API doc updated with the confirmed shapes.
- **Commit:** `feat(auth): add OTP login, session handling and static admin form`

### Phase 3 — Document upload
- Upload form: date picker, major head, dependent minor head, tag chips with debounced autocomplete, remarks, file picker with image/PDF validation.
- `buildUploadFormData` (JSON string in `data`); `useUploadDocument` with the optimistic-update skeleton.
- Success and error feedback; reset after success.
- **Acceptance:** invalid file types are rejected with a message; changing the major head resets the minor head; new and existing tags can both be added; the upload succeeds against the real API (verified by seeing it in a search); the failure path rolls back.
- **Commit:** `feat(upload): add document upload form with tags and validation`

### Phase 4 — Document search
- Filters: major head, minor head, tags, from/to date (validated: from ≤ to), global text search.
- URL-synced filters; server pagination; loading, empty and error states; clear filters.
- Zod response validation through the adapter.
- **Acceptance:** each filter issues the correct request (checked in the network tab); pagination offsets are correct; the empty state appears when nothing matches.
- **Commit:** `feat(search): add filtered, paginated document search`

### Phase 5 — Preview and downloads
- Results actions: preview dialog (PDF and image), "unsupported" message, single download.
- Basic ZIP-all (main-thread version only if needed as a stepping stone, replaced in Phase 6).
- Applies the outcome of the file-URL finding (API doc §4.2 scenarios).
- **Acceptance:** PDF and image preview; the unsupported message for other types; downloads produce the correct file.
- **Commit:** `feat(documents): add preview and download actions`

### Phase 6 — Advanced mandatory engineering
- Optimistic upload (and tag) finalised, with rollback tested.
- Virtualized results for 1,000+ rows.
- Web Worker ZIP with progress, cancel and error reporting.
- Zod hardening across all request and response boundaries.
- IndexedDB offline cache and the offline banner.
- Documented limitation: Delete is not available from the backend.
- **Acceptance:** DOM row count stays small with 1,000+ items; the main thread stays responsive during ZIP (no long tasks); offline mode shows the last cached search; a failed upload rolls back visibly.
- **Commit(s):** one per sub-feature (`feat(perf): virtualize results`, `feat(zip): build archives in a web worker`, `feat(offline): cache searches in IndexedDB`, …)

### Phase 7 — Testing, documentation and deployment
- Fill test gaps; coverage report; optional Playwright smoke test.
- README: overview, stack, setup, env, scripts, architecture, API limitations, testing, deployment.
- Accessibility and responsive pass (360 / 768 / 1280 px); Lighthouse check.
- Vercel deploy steps (`vercel.json` rewrite, env var), plus the post-deploy smoke checklist.
- **Commit:** `docs: add README and finalize deployment configuration`

### Phase 8 — Optional AI features (only after the mandatory scope is accepted)
- 7.1 NL search: `chrono-node` parser to filters (client-only first). Optional LLM through a Vercel Function (key in a Vercel env var).
- 7.2 OCR auto-tag: Tesseract.js in a worker, suggestions as tag chips. Always user-confirmed.
- **Commit:** `feat(ai): add natural-language search and OCR tag suggestions`

---

## 8. Testing strategy

### 8.1 Principles
- Test behaviour, not implementation.
- API is mocked with **MSW** at the network layer in tests only. Production code contains no mocks or fake success paths.
- Mock payloads must be copied from **real captured responses** (stored under `src/test/fixtures/`). Until a real response is captured, no fixture for that endpoint is written (no invented shapes).
- Every bug fix gets a regression test.

### 8.2 Test pyramid

| Level | Tooling | What is covered |
|---|---|---|
| Unit | Vitest | Zod schemas, adapters, `buildUploadFormData` (the `data` field is a JSON string and no manual Content-Type), `buildSearchRequest` mapping and offsets, date helpers (`DD-MM-YYYY`), file-type guards, unique file names, cache key hashing, `zipCore` (output contains the expected entries) |
| Hook | Vitest + RTL + MSW | Auth flow, `status:false` normalisation, the 401 → logout path, tag debounce, optimistic upload `onMutate`/`onError` rollback, offline fallback selection |
| Component | RTL + user-event | Login steps and errors, upload form validation (type rejection, dependent dropdown reset, chips), search filters (from > to rejected), preview dialog states (pdf, image, unsupported), the virtualized list renders a bounded number of nodes |
| Storage | Vitest + `fake-indexeddb` | Cache read, write and eviction, stale marking |
| Worker | Vitest on `zipCore` (pure), manual browser verification for the real worker | The worker is verified by a real browser run (jsdom has no true Worker) |
| E2E (optional) | Playwright | Login screen → protected redirect; search page against a stubbed network; offline toggle |
| Manual | Real API | Real OTP login, a real upload that is found by search, real preview, download and ZIP, and the CORS finding |

### 8.3 Specific verifications required by the assignment

| Requirement | How it is verified |
|---|---|
| 6.1 Rollback | Force the upload to fail (MSW 500 and an offline toggle) and assert that the optimistic row disappears and the error toast shows |
| 6.2 Virtualization | Render 5,000 generated rows; assert the DOM row count is below a small bound; scroll and assert the window changes |
| 6.3 Worker | In a browser run, confirm the ZIP is created inside a worker (DevTools worker thread, a Performance trace with no long main-thread task during packing) |
| 6.4 Zod | Feed malformed responses and assert the "unexpected response" UI, not a crash |
| 6.5 Offline | Run a search online, switch DevTools to Offline, reload the page or search again, and confirm the cached results and the banner |
| Responsive | Manual checks at 360, 768 and 1280 px plus keyboard-only navigation |

### 8.4 Quality gates per phase
`npx tsc --noEmit` → `npm run lint` → `npm run test` (once tests exist) → `npm run build`. A failure caused by new work must be fixed before the phase is reported complete. Anything not run is stated explicitly in the report.

### 8.5 What will be reported honestly
Real-API behaviour I could not verify (for example, no registered number available, or OTP not received) is reported as **unverified**, not as passing.

---

## 9. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Search rows have no file URL | Preview, download and ZIP are impossible | Detect in Phase 2. Report to the owner. No fake URLs. |
| File host lacks CORS | The ZIP worker cannot read bytes | Fall back for single downloads. A Vercel Function proxy for the ZIP would need your approval. |
| The OTP number is not registered or the OTP does not arrive | Blocks all authenticated work | Resolve before Phase 2 (decision 1 below). |
| Response shapes differ from the adapters | Rework | Adapters are isolated. Zod catches mismatches early. |
| Server rejects strict JSON in `data` | Upload fails | Isolated in `buildUploadFormData`. Adjust after a real test. |
| Search caps `length` | The 1,000+ requirement | Chunked fetching by `start`. |
| 2-day timeline in the PDF versus the scope | Incomplete work | Phase order puts mandatory features first. |
| Token in `localStorage` | XSS exposure | Documented. CSP and sanitised rendering. No `dangerouslySetInnerHTML`. |
| Version drift (Tailwind or shadcn) | Setup breakage | Pin the resolved versions in Phase 1. |

---

## 10. Definition of done (whole project)

- All of PDF Sections 1–6 are implemented and verified against the real API where the API permits.
- `tsc`, lint, tests and the production build are green.
- No `any` without a justified comment; no hardcoded API URL; no mock data in production code.
- The README documents setup, scripts, architecture, **API limitations (Delete, Download, minor heads, create-user)** and testing.
- Deployed on Vercel with the SPA rewrite; the live URL and the GitHub URL are ready to submit.
- Git history is incremental, with meaningful commit messages (committed by the owner).

---

## 11. Decisions pending from the owner

| # | Decision | Default if no answer |
|---|---|---|
| 1 | Registered mobile number and a way to receive the OTP during Phase 2, to capture the real response shapes. This is a **blocker** for Phases 2–5. | Phase 1 can proceed without it. |
| 2 | Delete (§6.1): there is no API. Choice: (a) optimistic upload and tag only, with Delete documented as unavailable, or (b) add a clearly labelled local-only delete. | (a) |
| 3 | Project location: `d:\devboxin_work\dms\dms-frontend`, with `git init` run by me (no commits). These two documents will be moved into its `docs/` folder. | As stated |
| 4 | Should `/admin/users` be visible to all authenticated users, given that no role information exists? | Yes, with a "demo only" notice |
| 5 | Token storage: `localStorage` (persists) or `sessionStorage` (more secure, ends with the tab). | `localStorage` |
| 6 | Whether to email `nk@allsoft.co` with the questions about Delete, Download and file URLs. I can draft the email for you. | Draft only on request |

---

## 12. Next step

**Waiting for your explicit approval to start Phase 1.** Reply "Approve Phase 1", and optionally answer the decisions in §11.
