# Assignment compliance report

Checked against *Front-End Developer Assignment: Document Management System Interface* (PDF, 5 pages),
on 2026-12-15, and re-checked against the **live API with a registered number on 2026-12-16**. **Status key:** ✅ done and verified · ⚠️ done, with a limitation caused by the backend or
by something not yet verifiable · ❌ not done.

**How things were verified.** "Unit" means an automated Vitest test (55 files, 574 tests, all passing on 2026-12-16).
"Browser" means exercised by hand in Chrome against a **production build served with the
`vercel.json` headers**, a mock of the five endpoints (`scripts/mock-api.mjs`-style, invented response
bodies) and the real browser IndexedDB. "Live" means checked with curl against the real Allsoft API
on 2026-12-16 (login, tags, search filters, files); details in `docs/API_INTEGRATION_DOCUMENTATION.md` §17.
Uploading to the real API was **not** tried, because a test document could not be deleted again.

## Section 1: Project setup

| Req | Status | Evidence |
|---|---|---|
| 1.1 React + TypeScript project, repository URL at the start | ✅ | Vite + React 19 + strict TypeScript. Repository URL at the top of the README: https://github.com/Vidyashankar5077/dms |
| 1.2 Routing, components, services | ✅ | React Router 7 with lazy, protected routes; `components/`, `services/`, `adapters/`, `hooks/` layers; layering enforced by `architecture.test.ts` |

## Section 2: Registration and login

| Req | Status | Evidence |
|---|---|---|
| 2.1 OTP login; token from OTP validation sent on later requests | ✅ | Two-step flow; token sent in the `token` header on every request. Live: real OTP accepted, token found at `data.token`, and authenticated tags/search calls succeeded with it. `data.token` is the built-in default; a reply without a token stops sign-in with a clear message (request a new OTP) |
| 2.2 Mobile number is your own | n/a (data) | Entered at runtime; nothing hard-coded |
| 2.3 Static admin user-creation form (username, password) | ✅ | `/admin/users`; Zod-validated; nothing is sent (no endpoint exists); labelled as a demonstration |

## Section 3: File upload

| Req | Status | Evidence |
|---|---|---|
| 3.1.1 Date picker | ✅ | Unit + browser |
| 3.1.2 Personal / Professional (`major_head`) | ✅ | Unit + browser; request body checked on the mock server |
| 3.1.3 Dynamic second dropdown (`minor_head`) | ⚠️ | Names for Personal, departments for Professional, as in the brief. Static, configurable data because the API has no master-data endpoint |
| 3.1.4 Tag chips; reuse existing tags; new tags saved automatically | ✅ | Chips, debounced suggestions from `/documentTags`, new tags sent with the document (browser: `finance` + new `e2e-newtag` arrived as `tags:[{tag_name}]`). Live: the real response is `{ data: [{ id, label }] }` (156 tags); the adapter was fixed to read it |
| 3.1.5 Remarks | ✅ | Unit + browser |
| 3.1.6 Only image and PDF | ✅ | Declared type, size, **and magic bytes**. Browser-checked: renamed text file, `.exe`, SVG, 11 MB and empty file each rejected with a specific message |

## Section 4: File search

| Req | Status | Evidence |
|---|---|---|
| 4.1.1 Category dropdowns | ✅ | Category and name/department; unit + browser |
| 4.1.2 Tags | ✅ | Autocomplete chips; browser-checked filtering |
| 4.1.3 From / To date | ✅ | Live: the API filters by `YYYY-MM-DD` (the same range as `DD-MM-YYYY` returned 0 rows); the request was fixed accordingly. Unit |
| Pagination | ✅ | `start`/`length`; browser: page 3 of 25 = rows 51–75, last page, past-the-end page, 150-row category filter, empty result |
| Real search response | ✅ | Live: `{ data, recordsTotal, recordsFiltered }`; category, tag and date filters and paging checked. Rows carry no tags, so the Tags column is empty for real data |

## Section 5: Preview and download

| Req | Status | Evidence |
|---|---|---|
| 5.1 Results with preview / download | ✅ | Live: rows carry `file_url`, a 30-minute pre-signed S3 URL on a bucket **without CORS**. Files are read through the same-origin `/file-proxy` (Vercel rewrite; Vite proxy locally); three real files fetched byte-for-byte through `vite preview`. `file_url` is the built-in default key. ⚠️ Not yet checked on the deployed site |
| 5.2 Preview PDF and images; message for unsupported types | ✅ | PDFs are drawn by pdf.js onto canvases at the width of the viewing area (re-measured on resize, with zoom), because the browser's own viewer in an iframe mis-sized itself in a narrow modal and is missing on Android and partial on iOS (changed 2026-12-16; unit-tested, **not yet checked in a real browser**). Images and unsupported types: browser (production CSP) and unit. Type decided from bytes |
| 5.3 Download one file; download all as ZIP | ✅ | Browser: single download produced `Invoice 1.pdf` (valid PDF); 4-file ZIP produced with the right 4 entries. Real files go through the same proxy as 5.1. A labelled demo-files fallback exists for when rows have no file URL |

## Section 6: Advanced performance, architecture and resilience (mandatory)

| Req | Status | Evidence |
|---|---|---|
| 6.1 Optimistic UI with rollback (upload, tag, **delete**) | ⚠️ | TanStack `onMutate`/`onError`/`onSettled`. Upload: instant "Recent uploads" entry and a "Syncing" row in cached results; on a real HTTP 500 from the mock the entry shows Retry/Edit again and the cached count returned to its previous value (browser). Tags: optimistic suggestions only. **Delete is not implemented: the API has no delete endpoint**, and no fake exists |
| 6.2 Virtualised rendering of 1,000+ results | ✅ | `@tanstack/react-virtual`. Browser: a 1,000-row page (1,501 in total) kept 16 rows in the DOM (787 nodes in the whole page), `aria-rowcount` 1001; scrolling the full list at up to 24,000 px/s produced no frame over 33 ms in the final measurement (see note) |
| 6.3 ZIP in a Web Worker | ✅ | `fflate` in `zip.worker`; browser: the page constructed the worker from `/assets/zip.worker-*.js` (allowed by the CSP) and the job reported running in the worker. Unit: errors, stall, cancel, one-job guard; `fflate` is only in the worker chunk |
| 6.4 Strict runtime validation (Zod) | ✅ | Forms, requests and all responses; masked "unrecognised format" error verified in the browser |
| 6.5 Offline fallback (IndexedDB) | ✅ | Browser, production build, real IndexedDB: with the mock API's connections dropped and a fresh page load, the saved 25 rows were restored with the banner and "(saved copy)"; after the API returned, *Try again now* replaced them with live data and showed "Back online". TTL/version/owner/pruning/corruption covered by unit tests |

> **Scrolling note.** Two earlier measurements in the same browser disagreed: the first runs showed
> about 50 ms per frame during programmatic scrolling and later runs showed 16.7 ms. The slow state
> disappeared after I moved the mouse pointer and I could not attribute it to the application (a
> standalone scroller with copies of the app's own row markup was smooth, and isolating features by
> CSS pointed to nothing in the app's own code). The row component was nevertheless changed so a row
> that did not move stays memoised. Treat the performance figure as "smooth in my environment",
> not as a benchmark.

## Section 7: Bonus (AI-driven and smart features)

✅ **Attempted after Sections 1–6** (Phase 8). See README → *AI bonus features*.

| # | Requirement | Status |
|---|---|---|
| 7.1 | Natural-language search, chrono-node dates, mapped to the existing search API | ✅ Built-in parser (real, tested, verified in a browser against a mock API). **Optional Groq mode** via a same-origin Vercel Function; the key is server-side only. ⚠️ Groq itself was **never called live** (no key): the function was exercised with mocked and stubbed upstreams |
| 7.2 | OCR in a Web Worker, PDF pages rendered to images, suggested tags, accept/reject | ✅ Real Tesseract.js (own Web Worker, self-hosted) and pdf.js; image, text-layer PDF and scanned-PDF paths verified in a browser under the production CSP. Accept/reject is explicit and nothing is saved without Upload |

Caveats: the API has no upload-date filter, so "uploaded last week" matches the document date (the UI says so); OCR is English only and reads the first 3 pages of a scanned PDF; the first OCR run downloads about 5 MB (self-hosted).

## Additional instructions

| Item | Status | Evidence |
|---|---|---|
| State management | ✅ | TanStack Query (server state), React context (session), URL state (filters), React Hook Form |
| Responsive design | ✅ | Browser, 320 / 390 / 768 / 1024 / 1440 px on dashboard, upload, search and admin: no horizontal overflow; mobile drawer navigation; results collapse columns by breakpoint |
| README with run instructions, tests and overview | ✅ | `README.md` |

## Submission guidelines

| Item | Status | Notes |
|---|---|---|
| Deploy to Vercel | ✅ | https://dms-nine-iota.vercel.app. Deep links (`/login`, `/search`) return the app, a missing asset returns 404, and the CSP and security headers are served. Redeploy needed for the 2026-12-16 fixes (no extra variables) |
| `vercel.json` rewrite for client-side routes | ✅ | Equivalent to the brief's reference, but it leaves `/assets/` alone so a missing chunk 404s instead of returning HTML. Verified with a local server that applies the same rewrite and header rules (deep links return the app, assets return files, missing assets 404), and on the Vercel deployment with the same checks |
| Mock data or scripts | ✅ | `scripts/mock-api.mjs` (+ `npm run dev:mock`), `src/demo/` demo files |
| Postman collection | ✅ | `postman/`: collection + production and local-mock environments, automatic token capture, error-case folder, tests on every request. All 13 requests checked against the local mock API |
| Incremental commits with meaningful messages | ✅ | Incremental commits with descriptive messages, all pushed to `origin/main` |
| Submit GitHub URL and Vercel URL | user action | |

## Open risks, in order of importance

1. **Redeploy** with the current code (the verified values are built in; no extra Vercel variables needed).
2. **File proxy on Vercel** was checked only through the equivalent Vite proxy; open one preview on the
   deployed site.
3. **Upload against the real API** was not sent (no way to delete a test document), so the success body and
   that the server accepts the `user_id` we send (the login's `user_id`, since 2026-12-16; the mobile
   number only for sessions saved earlier) are unconfirmed.
4. **Delete** has no endpoint.
