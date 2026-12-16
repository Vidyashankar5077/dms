# Assignment compliance report

Checked against *Front-End Developer Assignment: Document Management System Interface* (PDF, 5 pages),
on 2026-12-15. **Status key:** ✅ done and verified · ⚠️ done, with a limitation caused by the backend or
by something not yet verifiable · ❌ not done.

**How things were verified.** "Unit" means an automated Vitest test (54 files, 564 tests, all passing on 2026-12-16).
"Browser" means exercised by hand in Chrome against a **production build served with the
`vercel.json` headers**, a mock of the five endpoints (`scripts/mock-api.mjs`-style, invented response
bodies) and the real browser IndexedDB. **Nothing below was verified against a successful response
from the real Allsoft backend**, because that needs a registered mobile number and OTP.

## Section 1: Project setup

| Req | Status | Evidence |
|---|---|---|
| 1.1 React + TypeScript project, repository URL at the start | ✅ | Vite + React 19 + strict TypeScript. Repository URL at the top of the README: https://github.com/Vidyashankar5077/dms |
| 1.2 Routing, components, services | ✅ | React Router 7 with lazy, protected routes; `components/`, `services/`, `adapters/`, `hooks/` layers; layering enforced by `architecture.test.ts` |

## Section 2: Registration and login

| Req | Status | Evidence |
|---|---|---|
| 2.1 OTP login; token from OTP validation sent on later requests | ⚠️ | Two-step flow built; token sent in the `token` header on every request (unit + browser). **The real `validateOTP` success body is unobserved, so sign-in fails closed until `VITE_VALIDATE_OTP_TOKEN_PATH` is set.** Browser-verified end to end only against the mock (`data.token`); real failures verified by live probes (unregistered number, wrong OTP) |
| 2.2 Mobile number is your own | n/a (data) | Entered at runtime; nothing hard-coded |
| 2.3 Static admin user-creation form (username, password) | ✅ | `/admin/users`; Zod-validated; nothing is sent (no endpoint exists); labelled as a demonstration |

## Section 3: File upload

| Req | Status | Evidence |
|---|---|---|
| 3.1.1 Date picker | ✅ | Unit + browser |
| 3.1.2 Personal / Professional (`major_head`) | ✅ | Unit + browser; request body checked on the mock server |
| 3.1.3 Dynamic second dropdown (`minor_head`) | ⚠️ | Names for Personal, departments for Professional, as in the brief. Static, configurable data because the API has no master-data endpoint |
| 3.1.4 Tag chips; reuse existing tags; new tags saved automatically | ⚠️ | Chips, debounced suggestions from `/documentTags`, new tags sent with the document (browser: `finance` + new `e2e-newtag` arrived as `tags:[{tag_name}]`). The real `documentTags` response is unobserved (adapter accepts an array or `{data: []}` of strings or `{tag_name}`) |
| 3.1.5 Remarks | ✅ | Unit + browser |
| 3.1.6 Only image and PDF | ✅ | Declared type, size, **and magic bytes**. Browser-checked: renamed text file, `.exe`, SVG, 11 MB and empty file each rejected with a specific message |

## Section 4: File search

| Req | Status | Evidence |
|---|---|---|
| 4.1.1 Category dropdowns | ✅ | Category and name/department; unit + browser |
| 4.1.2 Tags | ✅ | Autocomplete chips; browser-checked filtering |
| 4.1.3 From / To date | ✅ | `DD-MM-YYYY` in the request (assumption A-5); unit |
| Pagination | ✅ | `start`/`length`; browser: page 3 of 25 = rows 51–75, last page, past-the-end page, 150-row category filter, empty result |
| Real search response | ⚠️ | Unobserved; adapter fails closed and shows the structure |

## Section 5: Preview and download

| Req | Status | Evidence |
|---|---|---|
| 5.1 Results with preview / download | ⚠️ | Built. Needs a file URL from the search row, whose field name is unknown (set `VITE_SEARCH_FILE_URL_KEY`); the API has no download endpoint |
| 5.2 Preview PDF and images; message for unsupported types | ✅ | Browser (production CSP): PDF in the browser viewer and PNG rendered from blobs with no CSP violations; unsupported types show a message (unit). Type decided from bytes |
| 5.3 Download one file; download all as ZIP | ✅ / ⚠️ | Browser: single download produced `Invoice 1.pdf` (valid PDF); 4-file ZIP produced with the right 4 entries. Same limitation on the file URL as 5.1. A labelled demo-files fallback exists for when rows have no file URL |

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
| Deploy to Vercel | ✅ | https://dms-nine-iota.vercel.app. Deep links (`/login`, `/search`) return the app, a missing asset returns 404, and the CSP and security headers are served. `VITE_VALIDATE_OTP_TOKEN_PATH` still has to be set in Vercel once a real sign-in succeeds |
| `vercel.json` rewrite for client-side routes | ✅ | Equivalent to the brief's reference, but it leaves `/assets/` alone so a missing chunk 404s instead of returning HTML. Verified with a local server that applies the same rewrite and header rules (deep links return the app, assets return files, missing assets 404), and on the Vercel deployment with the same checks |
| Mock data or scripts | ✅ | `scripts/mock-api.mjs` (+ `npm run dev:mock`), `src/demo/` demo files |
| Postman collection | ✅ | `postman/`: collection + production and local-mock environments, automatic token capture, error-case folder, tests on every request. All 13 requests checked against the local mock API |
| Incremental commits with meaningful messages | ✅ | Incremental commits with descriptive messages, all pushed to `origin/main` |
| Submit GitHub URL and Vercel URL | user action | |

## Open risks, in order of importance

1. **Sign-in on the deployed site cannot succeed until the real `validateOTP` body is known** and `VITE_VALIDATE_OTP_TOKEN_PATH` is set. One real login would settle this and the next two items.
2. **Preview/download/ZIP need the real search response** (file URL field), and whether the file host allows cross-origin reads from the Vercel origin and accepts requests without the `token` header.
3. **Maximum `length`** the search endpoint accepts is unknown; the client therefore requests at most 100 rows at a time.
4. The production Content-Security-Policy was verified only on a local server; check the browser console on the real deployment.
