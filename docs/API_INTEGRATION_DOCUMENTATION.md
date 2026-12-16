# API Integration Documentation — Allsoft DMS

Status: written in Phase 0 and extended per phase. Last verified: **2026-12-16, against the live API
with a registered number**: see [§17](#17-live-api-verification-2026-12-16), which supersedes the
assumptions and "unknown" markers in the earlier sections where they disagree.

Sources of truth:
1. `Frontend_Assignment_React_DMS.pdf`
2. `allsoft Document Management.postman_collection.json`
3. Live probes with curl on 2026-12-15, using empty payloads only (no OTP sent, no data written).

Legend used throughout this document:

| Tag | Meaning |
|---|---|
| ✅ **CONFIRMED** | Present in the Postman collection or the PDF, or observed in a live probe. |
| ❓ **UNKNOWN** | Not documented and not yet observed. Must not be coded as fact. |
| ⚠️ **ASSUMPTION** | A working guess. It must live in one adapter or constant, be flagged in code, and be verified in Phase 2 or 3. |
| ❌ **MISSING** | No endpoint or capability exists in the supplied collection. |

---

## 1. Base configuration

| Item | Value | Status |
|---|---|---|
| Base URL | `https://apis.allsoft.co/api/documentManagement` | ✅ |
| Env variable | `VITE_API_BASE_URL` (no hardcoded URL in source) | decision |
| Auth header | `token: <token>` (NOT `Authorization: Bearer`) | ✅ Postman |
| JSON requests | `Content-Type: application/json` | ✅ |
| Upload | `multipart/form-data`. Axios/browser must generate the boundary, so the header is never set manually. | ✅ Postman |
| All endpoints use | `POST` | ✅ |
| Token lifetime / expiry | — | ❓ |
| Rate limits: **5 calls a second** and **200 an hour**. Over either, HTTP 503 with a plain text body and **no CORS header**, so the browser sees a network error. The client paces itself to 4 a second, does not retry automatically and reuses dashboard figures for 5 minutes. Whether the limit is per IP or shared is unknown. | 503 seen with `curl` on `documentTags` | ✅ observed 2026-12-16 |

> The Postman `host` field contains a full URL (`https://apis.allsoft.co/api/documentManagement/`), which is a collection quirk. The `raw` URLs are authoritative and are used here.

### 1.1 Observed transport behaviour (live probes)

| Observation | Evidence | Status |
|---|---|---|
| Business errors return **HTTP 200** with `{"status": false, ...}` | `generateOTP` and `validateOTP` with empty values | ✅ observed |
| The error message field is **inconsistent**: `data` on `generateOTP`, `message` on `validateOTP` and on the 401 body | see §2 | ✅ observed |
| A missing or invalid token returns **HTTP 401** `{"message":"Un-Authorized Request.","status":false}` | `documentTags` and `searchDocumentEntry` without a token | ✅ observed |
| CORS preflight returns `Access-Control-Allow-Origin: *`. `Access-Control-Allow-Headers` echoes `token,content-type`. | `OPTIONS` on `searchDocumentEntry` and `generateOTP` | ✅ observed |
| `Access-Control-Allow-Methods` is not sent. This is acceptable because `POST` is a CORS-safelisted method. | same | ✅ observed |
| Responses carry `Cache-Control: no-cache` | all | ✅ observed |
| Server stack | .NET + MySQL | ✅ PDF |

**Consequences for the client**

- The Axios **response interceptor** must treat `status === false` in an HTTP-200 body as an error. It must normalise the `data` or `message` field into one `ApiError`. Otherwise failures look like successes.
- Treat **HTTP 401** as session expiry: clear the token and redirect to `/login`.
- No Vercel proxy is needed for the JSON endpoints, because CORS is open. File downloads are separate (see §4).

---

## 2. Endpoint catalogue

### 2.1 `POST /generateOTP`

**Feature mapping:** Login screen, step 1 (PDF §2.1, §2.2).
**Auth:** none.

Request (✅ Postman):
```json
{ "mobile_number": "string" }
```

Responses:

| Case | Body | Status |
|---|---|---|
| Unregistered / empty number | `{"status":false,"data":"This Mobile Number is not yet Registered."}` (HTTP 200) | ✅ observed |
| Success | ❓ presumably `status: true` plus a message. Exact shape unknown. | ❓ |

Notes:
- ✅ Only **registered** mobile numbers get an OTP. The PDF says to use your own number, so it must be registered with Allsoft.
- ❓ Mobile number format (with or without a country code, length) is unknown. The client will validate only "digits, plausible length" and let the server decide.
- ❓ OTP length (4 or 6 digits) and expiry are unknown. The OTP input must not hard-code a length.
- ❓ Resend cooldown or throttling is unknown. The UI will add a client-side resend timer but will not claim it is server-enforced.

### 2.2 `POST /validateOTP`

**Feature mapping:** Login screen, step 2. Obtains the token (PDF §2.1).
**Auth:** none.

Request (✅ Postman):
```json
{ "mobile_number": "string", "otp": "string" }
```

Responses:

| Case | Body | Status |
|---|---|---|
| Invalid OTP | `{"status":false,"message":"Error : Invalid OTP"}` (HTTP 200) | ✅ observed |
| Success | Contains a token (✅ PDF: "a token will be generated and sent in OTP Validation endpoint response"). **Field name and nesting are ❓** (could be `token`, `data.token`, `data`, …). | ❓ |
| Other user fields in the success body (user id, name, role) | — | ❓ |

Adapter plan: `adaptValidateOtpResponse(raw: unknown): { token: string; ... }` is the **only** place that knows where the token lives. The Zod schema is written after a real response is captured. Until then it is a stub that fails loudly. It must never guess.

### 2.3 `POST /saveDocumentEntry`

**Feature mapping:** Upload page (PDF §3), optimistic upload (§6.1).
**Auth:** `token` header.
**Content-Type:** `multipart/form-data` (boundary generated by the browser).

Form fields (✅ Postman):

| Field | Type | Notes |
|---|---|---|
| `file` | binary | Only image and PDF allowed (✅ PDF §3.1.6). Server-side enforcement ❓. File size limit ❓. |
| `data` | **string** containing JSON | Must be `JSON.stringify(...)`. |

`data` payload (✅ Postman example; see the caveat below):
```json
{
  "major_head": "Professional",
  "minor_head": "Accounts",
  "document_date": "12-02-2024",
  "document_remarks": "Test Remarks",
  "tags": [ { "tag_name": "RMC" }, { "tag_name": "2024" } ],
  "user_id": "nitin"
}
```

| Item | Status |
|---|---|
| Key names above | ✅ Postman |
| `document_date` format `DD-MM-YYYY` | ✅ from the single example. ⚠️ Not stated as a rule. |
| `major_head` values `Personal` / `Professional` | ✅ PDF §3.1.2. The Postman example uses `"Company"`, which conflicts. ⚠️ Follow the PDF. Verify the server accepts it. |
| `minor_head` values | ✅ PDF gives examples only (names: John, Tom, Emily…; departments: Accounts, HR, IT, Finance…). The server's accepted set is ❓. |
| Postman `data` string is **not valid JSON** (unquoted keys). | ✅ observed in the collection. ⚠️ The client sends strict JSON. If the server rejects it, that is a Phase 3 finding. |
| `user_id` | ❓ Is it required? Does the server derive it from the token? What value is expected (it is `"nitin"` in the example)? ⚠️ Temporary assumption: send the authenticated user identifier if known, else the mobile number. **Not confirmed.** |
| New tags are "saved automatically" | ✅ PDF §3.1.4. ❓ The mechanism is presumably server-side creation when the upload is processed. There is no separate "create tag" endpoint. |
| Success response (document id, file URL, etc.) | ❓ |
| Error response shape | ❓ (assume the normalised `status:false` envelope. ⚠️) |
| Empty `remarks` or empty `tags` allowed | ❓ |

### 2.4 `POST /searchDocumentEntry`

**Feature mapping:** Search page (PDF §4), results list, preview, download, ZIP (PDF §5), virtualization (§6.2), offline cache (§6.5).
**Auth:** `token` header.

Request (✅ Postman):
```json
{
  "major_head": "",
  "minor_head": "",
  "from_date": "",
  "to_date": "",
  "tags": [ { "tag_name": "" } ],
  "uploaded_by": "",
  "start": 0,
  "length": 10,
  "filterId": "",
  "search": { "value": "" }
}
```

| Field | Frontend mapping | Status |
|---|---|---|
| `major_head`, `minor_head` | Category filters (PDF §4.1.1) | ✅ |
| `from_date`, `to_date` | Date range (PDF §4.1.3). **Format ❓.** ⚠️ Assume the same `DD-MM-YYYY` as upload, to be verified. | ❓ |
| `tags` | Tag filter, an array of `{tag_name}` objects (PDF §4.1.2) | ✅ shape. Matching semantics (AND vs OR) ❓. |
| `uploaded_by` | Optional filter. Not required by the PDF. | ✅ field. Value semantics ❓. |
| `start`, `length` | Offset-based pagination (DataTables-style) | ✅ fields. ⚠️ `start` is a row offset, not a page number. This is inferred from the name. |
| `search.value` | Global text search | ✅ field. Which columns it searches ❓. |
| `filterId` | Unknown purpose | ❓ Send `""`. |
| Empty values mean "no filter" | ❓ assumed from the Postman defaults. ⚠️ |
| Max `length` | ❓ This matters for the "1,000+ results" requirement. |

Response: **❓ entirely unknown.** The following are all unconfirmed:
- Envelope (`{status, data: [...]}` vs DataTables-style `{recordsTotal, recordsFiltered, data}`).
- Row fields: id, file name, file URL or path, MIME type, major/minor head, document date, remarks, tags, uploaded-by, upload timestamp.
- Total count for pagination.
- Date format in rows.
- Whether the file URL is absolute or relative to some host.
- Whether results are sorted, and by what.

> **Highest-risk unknown in the project.** Preview, download and ZIP all depend on the file URL field (see §4). The `start`/`length` naming strongly resembles DataTables server-side paging, but that is only a hint. Do not code against it.

### 2.5 `POST /documentTags`

**Feature mapping:** Tag autocomplete on Upload (PDF §3.1.4) and optionally on Search (PDF §4.1.2).
**Auth:** `token` header.

Request (✅ Postman):
```json
{ "term": "string" }
```

| Item | Status |
|---|---|
| `term` is the search string | ✅ field. ⚠️ Assumed partial / prefix match. |
| Empty `term` returns all tags | ❓ |
| Response shape (array of strings vs `{tag_name}` objects vs wrapped in `data`) | ❓ |
| Result limit / paging | ❓ |
| Case sensitivity | ❓ |

Client behaviour (decided, independent of response shape): debounce (≈300 ms), cancel stale requests (TanStack Query key per term), do not call on an empty term unless a probe shows the empty term is valid and cheap. Dedupe against tags already selected.

---

## 3. Feature ↔ endpoint matrix

| Frontend feature | PDF § | Endpoint(s) | Backend gap |
|---|---|---|---|
| OTP login | 2.1, 2.2 | `generateOTP`, `validateOTP` | success shapes ❓ |
| Session handling | 2.1 | token from `validateOTP`, header `token` | expiry ❓, no logout endpoint ❌ |
| Admin create user | 2.3 | **none** | ❌ no endpoint, static form |
| Upload form | 3.1 | `saveDocumentEntry` | response ❓, `user_id` ❓ |
| Minor-head dropdown | 3.1.3 | **none** | ❌ static lists in the client |
| Tag chips + autocomplete | 3.1.4 | `documentTags` | response ❓ |
| Search filters | 4.1 | `searchDocumentEntry` | response ❓, date format ❓ |
| Results list | 5.1 | `searchDocumentEntry` | row shape ❓ |
| Preview | 5.2 | file URL from the search row | ❓ URL, MIME and CORS |
| Individual download | 5.3 | file URL from the search row | ❌ no download endpoint |
| ZIP of all results | 5.3, 6.3 | file URLs, fetched inside a worker | ❌ no endpoint. ❓ CORS on the file host. |
| Optimistic upload / tag | 6.1 | `saveDocumentEntry` | response ❓ |
| Optimistic delete | 6.1 | **none** | ❌ no Delete endpoint |
| Virtualized results | 6.2 | `searchDocumentEntry` | ❓ max `length` |
| Offline cache | 6.5 | cached `searchDocumentEntry` results | none |
| NL search (bonus) | 7.1 | `searchDocumentEntry` (mapped filters) | none |
| OCR auto-tag (bonus) | 7.2 | client-side | none |

---

## 4. Missing backend capabilities

### 4.1 ❌ Delete

- No delete endpoint exists in the collection.
- The PDF §6.1 says "upload, tag, or delete files" should be optimistic with rollback.
- **Plan:**
  - Implement optimistic **upload** and optimistic **tag** (tags are persisted through `saveDocumentEntry`; no separate tag-edit endpoint exists, so "tag" optimism applies to the tags in the upload flow).
  - Do **not** fake a successful delete.
  - Document the limitation in the README.
  - Ask the owner (`nk@allsoft.co`) whether a delete endpoint exists.
  - If a delete API is later supplied, the mutation hook is the only thing that changes. It would be built with the same `onMutate`/`onError`/`onSettled` pattern as upload.
- Open decision: whether to also ship a clearly labelled local-only "hide from list" action. Default: **no**.

### 4.2 ❌ Download

- No download endpoint exists.
- Download, preview and ZIP therefore depend on a **file URL inside the search row** (❓).
- **Three outcomes are possible, and the design handles each:**

| Scenario | Handling |
|---|---|
| A. Rows contain an absolute, CORS-enabled file URL. | `fetch` → Blob. Preview via object URL. Download via `<a download>`. ZIP worker fetches the blobs. |
| B. Rows contain a URL on a host **without** CORS. | Individual download via a plain link or navigation still works. Inline preview of images (via `<img>`) may work. PDF preview via `<iframe>`/`<object>` may work, subject to `X-Frame-Options`. **The ZIP worker cannot read bytes** (opaque response). That would need a Vercel Function proxy. It is a design change and needs the owner's approval. |
| C. Rows contain no file URL or path. | Preview, download and ZIP cannot be done against the real backend. This is a **blocker to report to the owner**. The application will not invent a URL. |

- Verified in Phase 2 using one real search response.

### 4.3 ❌ Other missing items

| Missing | Handling |
|---|---|
| Create-user endpoint | The static admin form validates with Zod and shows a "UI only — not persisted" notice. It does not call the API and does not show fake success persistence. |
| Master data for minor heads | Static constants. |
| Logout / token revoke | Client clears the token. |
| Current-user profile | Derive from the mobile number the user typed. No `/me` endpoint. |
| Get-by-id document | Not available. Preview uses data already in the search row. |

---

## 5. Assumptions register

These must **not** be treated as confirmed. Each gets a `// ASSUMPTION(A-n)` marker in code and is closed or corrected in the phase noted.

| ID | Assumption | Where it is isolated | Verify in |
|---|---|---|---|
| A-1 | `validateOTP` success body exposes the token under a discoverable key. | `adaptValidateOtpResponse` | Phase 2; ✅ verified: `data.token` (§17) |
| A-2 | A successful `generateOTP` has `status: true`. | `adaptGenerateOtpResponse` | Phase 2; ✅ verified (§17) |
| A-3 | `status: false` in an HTTP-200 body is always a failure. | Axios interceptor | Phase 2 (observed for 2 endpoints only) |
| A-4 | The 401 body shape applies to all authenticated endpoints. | Axios interceptor | Phase 2 |
| A-5 | `document_date` and search `from_date`/`to_date` use `DD-MM-YYYY`. | `utils/date.ts` | Phase 3 and 4; ⚠️ half wrong: upload `DD-MM-YYYY` kept; search filters need `YYYY-MM-DD` (fixed, §17) |
| A-6 | `major_head` accepts `Personal` / `Professional`. | `constants/heads.ts` | Phase 3 |
| A-7 | `minor_head` accepts the static values we ship. | `constants/heads.ts` | Phase 3 |
| A-8 | The `user_id` sent on upload is the `user_id` that `validateOTP` returned. | `buildUploadPayload` | Changed 2026-12-16: the session now keeps `user_id` / `user_name` from the login, and upload sends `user_id` (the mobile number only for sessions saved before it was kept). ❓ Still unconfirmed against a real upload |
| A-9 | Strict JSON in the `data` form field is accepted (the Postman sample is not strict JSON). | `buildUploadFormData` | Phase 3 |
| A-10 | `start` is a row offset and `length` is the page size. | `buildSearchRequest` | Phase 4; ✅ verified (§17) |
| A-11 | Empty strings and an empty `tags` array mean "no filter". | `buildSearchRequest` | Phase 4; ✅ verified (§17) |
| A-12 | Multiple tags in a search combine in a way we can describe in the UI. | UI copy only. Do not claim AND or OR. | Phase 4 |
| A-13 | Search rows contain a usable file URL and MIME type or extension. | `adaptSearchRow` | Phase 2 (probe), Phase 5; ⚠️ URL yes (`file_url`), no MIME or file name (§17) |
| A-14 | The file host allows cross-origin `fetch` (needed for the ZIP). | `zip.worker.ts` | Phase 5/6; ❌ wrong: no CORS; same-origin proxy added (§17) |
| A-15 | `documentTags` supports partial matching on `term`. | `useTagSuggestions` | Phase 3 |
| A-16 | The server returns a total count that enables pagination. | `adaptSearchResponse` | Phase 4; ✅ verified: `recordsFiltered`/`recordsTotal` (§17) |
| A-17 | Large `length` values (≥1000) are accepted. | `useAllResults` | Phase 6; ✅ `length` 1000 accepted (§17) |
| A-18 | Tokens do not expire during a session. | Auth context (401 handling covers it regardless). | Phase 2 |
| A-19 | Uploaded documents appear in search immediately after upload. | Upload invalidation strategy | Phase 3 |
| A-20 | Server enforces its own file size limit. The client uses a conservative cap (⚠️ value TBD). | `schemas/upload.ts` | Phase 3 |
| A-21 | Search rows are objects. | `adaptSearchResponse` | Phase 4; ✅ verified (§17) |
| A-22 | Row field names echo the upload request keys (`major_head`, `minor_head`, `document_date`, `document_remarks`, `tags[{tag_name}]`, `user_id`/`uploaded_by`). Id, file name and file URL key names are unknown and left unmapped. | `ROW_FIELD_KEYS` | Phase 4; ⚠️ mostly: no `tags` in rows; id `document_id`, URL `file_url`, no name (§17) |
| A-23 | The envelope is `{ data: [...] }` (or a bare array); the total is DataTables-style `recordsFiltered` then `recordsTotal`, and may be absent. | `adaptSearchResponse` | Phase 4; ✅ verified (§17) |
| A-24 | An all-empty request lists every document the token can see (it is the Postman default). | `useDocumentSearch` | Phase 4; ✅ verified: 365 rows (§17) |
| A-25 | A search row carries a usable http(s) file URL in a top-level field (name unknown; set `VITE_SEARCH_FILE_URL_KEY`). | `getFileSource` | Phase 5; ✅ verified: `file_url` (§17) |
| A-26 | The file host answers a plain cross-origin `GET` (CORS) without the `token` header or cookies. Not verified; failures are reported with the cause that can be told apart. | `loadFile`, `zip.worker.ts` | Phase 5; ❌ wrong: no CORS; proxied (§17) |
| A-27 | Fetched bytes are the document itself (PDF or image). Type is taken from the bytes, not the URL, name or Content-Type. | `detectFileFromBytes` | Phase 5 |
| A-28 | The server accepts `length` up to 100 (the client never sends more; pages above 100 rows are split into several requests). The real maximum is unknown. | `API_MAX_LENGTH`, `splitSearchRequest` | Phase 6 |
| A-29 | Row order returned by the server is stable enough to concatenate consecutive `start`/`length` chunks into one page, and is replayed as received from the offline cache. | `mergeSearchPages`, `searchCache` | Phase 6 |
| A-30 | Tag-suggestion matching is substring-based (used only to place optimistic suggestions in cached lists; the next refetch corrects any mismatch). | `optimisticUpload` | Phase 6 |

---

## 6. Planned typed adapter layer

The rule is that **raw backend JSON never reaches components**.

```
Axios → interceptor (normalise status:false / 401) → Zod "raw" schema (lenient, permissive)
      → adapter (maps raw → domain model) → TanStack Query hook → UI
```

Planned domain models (names only. Field lists are finalised from real responses and **not** invented now):

- `AuthSession` { token, mobileNumber, ... }
- `DocumentRecord` { id?, fileName?, fileUrl?, mimeType?, majorHead, minorHead, documentDate, remarks, tags[], uploadedBy?, ... }
- `SearchResult` { items: DocumentRecord[], total? }
- `TagSuggestion` { name }

Fields marked `?` are optional because their presence in real responses is unconfirmed.

Planned error model:

```ts
class ApiError extends Error {
  kind: 'network' | 'unauthorized' | 'business' | 'validation' | 'unknown';
  httpStatus?: number;
}
```

If a Zod parse of a response fails, the UI shows a **"Unexpected response from server"** error. It never silently renders partial garbage and never fabricates a success.

---

## 7. Real-response capture protocol (Phase 2 prerequisite)

To close the ❓ items I need real samples. The owner must supply a registered mobile number and the OTP. The steps below can be run from the app's network tab or from Postman. Redact the token before pasting.

1. `generateOTP` with the real number → paste the full JSON body.
2. `validateOTP` → paste the full JSON body (redact the token).
3. `documentTags` with `term: ""` and `term: "a"` → paste both bodies.
4. `searchDocumentEntry` with all-empty filters, `start: 0, length: 10` → paste the body. Include one full row.
5. `searchDocumentEntry` with `length: 1000` → report whether it is accepted.
6. Take one search row's file URL and open it in a browser tab and in a cross-origin `fetch` → report whether it loads and whether CORS blocks it.
7. A test upload (one small PDF) → paste the `saveDocumentEntry` response and confirm it appears in search.

With these, Section 2 of this document is updated from ❓ to ✅ and the adapters get real Zod schemas.

---

## 8. Error handling matrix (client behaviour)

| Condition | Detection | UI |
|---|---|---|
| Offline / network failure | `error.response` is undefined, `navigator.onLine === false` | Toast plus (on search) the cached-results banner |
| HTTP 401 | status code | Keep the session (it ends only when the user signs out); show a banner and a toast with "Sign in again" (changed 2026-12-16 at the owner's request) |
| HTTP 200, `status:false` | interceptor | Inline form error or toast with the server message |
| Zod parse failure | adapter | "Unexpected response from server" error state |
| HTTP 5xx | status code | Generic retryable error state |
| Upload failure | mutation `onError` | Roll back the optimistic row, show a toast with a retry |
| Validation (client) | RHF + Zod | Field-level messages |

---

## 9. Security notes for the API layer

- The token is stored in `localStorage` (⚠️ XSS-exposed; acceptable for this assignment, documented in the README). `sessionStorage` is an alternative the owner may prefer.
- The token and mobile number are never logged.
- No API keys in the bundle. Any LLM bonus goes through a Vercel Function.
- `.env` is git-ignored. `.env.example` documents `VITE_API_BASE_URL`.
- Uploaded files are validated by MIME type **and** extension on the client. The server's validation is ❓ and the client check is a convenience, not a security control.

---

## 10. Phase 2 findings (2026-12-15)

**Newly confirmed (live probes and browser run)**

| Finding | Evidence |
|---|---|
| An invalid or fake token returns the same `401 {"message":"Un-Authorized Request.","status":false}` as a missing token (A-4 holds for `documentTags`). | curl + browser (`documentTags` with a fake token) |
| `generateOTP` for an unregistered number returns HTTP 200 `{"status":false,"data":"This Mobile Number is not yet Registered."}`. | curl + browser login attempt |
| `validateOTP` with a wrong OTP returns HTTP 200 `{"status":false,"message":"Error : Invalid OTP"}`. | curl |
| The Postman collection contains **no saved example responses** (`"response": []` for all five requests), so no success shape is documented anywhere in the supplied files. | collection inspection |

**Still unverified (blocks completing sign-in)**

- A-1: where the token lives in the `validateOTP` success body.
- A-2: that a `generateOTP` success body is not `status:false` (the client treats any non-failure 200 object as "OTP requested").

**How the client handles the gap**

- `src/adapters/authAdapters.ts` exports `VALIDATE_OTP_TOKEN_PATH = null`. While it is `null`, `adaptValidateOtpResponse`
  **fails closed**: it throws an `ApiError('unexpected-response')` whose `details` is the response *structure* (keys and
  types only, never values, so no token or OTP leaks). The login screen shows this under "Technical details".
- To finish: do one real login, copy that structure, and set the constant, e.g. `['data', 'token']`. No other file changes.
- Extraction logic is unit-tested with an injected path; the production constant is never guessed.

**Auth plumbing now implemented**: `token` header injection, `status:false` / 401 / network / timeout / 5xx normalisation
into `ApiError`, 401 session expiry (only when the request carried a token), `localStorage` session (`dms.session`)
validated with Zod, cross-tab sign-out sync, route guards with an open-redirect-safe return path.

---

## 11. Phase 3 (upload) status

**Request side: implemented exactly from the Postman collection**

| Endpoint | What the client sends |
|---|---|
| `POST /saveDocumentEntry` | `multipart/form-data` with `file` (binary) and `data` (a JSON **string**), header `token`. Content-Type is never set manually, so the browser adds the boundary. |
| `POST /documentTags` | `{ "term": "<debounced text>" }` as JSON, header `token`. Not called for an empty term. |

`data` is built by `buildUploadMetadata` and re-validated with Zod before sending:
`major_head`, `minor_head`, `document_date` (`DD-MM-YYYY`), `document_remarks`, `tags: [{ tag_name }]`, `user_id`.

**Response side: still unverified (no registered login was possible)**

| Item | Handling in code | Assumption |
|---|---|---|
| `saveDocumentEntry` success body | Any object that is not `status:false` counts as success; nothing else is read (no document id is assumed). | A-19 |
| `documentTags` response shape | `adaptTagsResponse` accepts a short list of CANDIDATE shapes: an array (top level or under `data`) of strings or `{ tag_name }` objects. Anything else raises `unexpected-response` with the masked structure; the UI then says suggestions are unavailable and tag creation keeps working. In dev the structure is logged to the console. | A-15 |
| `user_id` | The `user_id` from the login response is sent (the mobile number only for a session saved before it was kept). The Postman example uses `"nitin"`; whether the server accepts this value, or derives it from the token, is unconfirmed. One argument in `useUploadDocument`. | A-8 |
| `document_date` format | `DD-MM-YYYY`, from the single Postman example. One constant in `utils/date.ts`. | A-5 |
| Strict JSON in `data` | The Postman example is not valid JSON (unquoted keys). We send strict JSON; the server might reject it. | A-9 |
| Server limits (file size, tag count/length, remarks length) | Client caps are conveniences: 10 MB (override `VITE_MAX_UPLOAD_MB`), 20 tags, 50 chars per tag, 500 chars of remarks. | A-20 |

**There is no API for creating tags or for category master data.** New tags are sent as part of `saveDocumentEntry`
(the PDF says they are "saved automatically"); Minor Head lists are static sample data, overridable with
`VITE_MINOR_HEADS_PERSONAL` / `VITE_MINOR_HEADS_PROFESSIONAL`.

**To verify with a real login (checklist)**
1. Upload a small PDF with 2 tags (one existing, one new) and confirm it succeeds.
2. Confirm the document appears in `searchDocumentEntry` (Phase 4) and that the new tag is now returned by `documentTags`.
3. Paste the `documentTags` response structure (dev console prints it if it is not recognised).
4. Check that a non-JSON-strict or alternate `user_id` is not required.

---

## 12. Phase 4 (search) status

**Request (✅ keys from Postman): built by `buildSearchRequest`, validated with Zod before sending.**

| UI | Request field |
|---|---|
| Category / Name or Department | `major_head` / `minor_head` (`""` = any) |
| From / To date | `from_date` / `to_date`, `DD-MM-YYYY` or `""` (A-5) |
| Tags | `tags: [{ tag_name }]` (AND/OR semantics unknown, A-12; the UI does not claim either) |
| Search box | `search: { value }` (trimmed) |
| Page / page size | `start` = (page − 1) × size, `length` = size (A-10). Sizes 10/25/50/100. |
| – | `uploaded_by: ""`, `filterId: ""` always empty |

**Response (❓ never observed): isolated in `src/adapters/searchAdapters.ts`.**

- Accepted envelope: `{ data: [...] }` or a bare array. Total from `recordsFiltered`, else `recordsTotal`, else unknown (the UI then offers previous/next only and treats a short page as the last).
- Mapped fields: major/minor head, document date (shown reformatted only if it is `DD-MM-YYYY` or ISO, otherwise verbatim), remarks, tags (strings or `{tag_name}`), uploader (`uploaded_by`, `user_id`).
- **Not mapped (key names unknown): id, file name, file URL.** Without them the table uses remarks as the title, and Phase 5 cannot preview or download. Row keys are positional (`row-<offset>`) and never shown as ids.
- Fail-closed: a non-collection body, a non-object row, malformed tags, or a non-empty page where no known field is found all raise `unexpected-response` with the masked structure.
- Any `status:false` body surfaces the server message through the shared interceptor. If the API answers "no records" that way instead of with an empty list, it would show as an error; confirm with a real empty search.

**To finish this phase with a real login**
1. Open `/search` in dev, expand **Developer: response structure** under the table (or the error's **Technical details**) and paste it (keys and types only).
2. Tell me which key holds the document id, file name and file URL, and whether the total is reported.
3. Check how a search with no matches responds, and the maximum accepted `length`.

---

## 13. Phase 5 (preview, download, ZIP) status

**Finding: the API provides no usable file access that can be confirmed.**

- The Postman collection has no download or preview endpoint, and its search response has never been observed, so whether a row carries a file URL is **unknown** (A-25).
- Nothing was invented: no endpoint is called, no field name is guessed. The file URL / file name / id fields are mapped only when named in the environment (`VITE_SEARCH_FILE_URL_KEY`, `VITE_SEARCH_FILE_NAME_KEY`, `VITE_SEARCH_ID_KEY`; relative URLs resolve against `VITE_FILE_BASE_URL`).
- With none set, every row reports `unavailable` and the UI says so. **Real download integration is therefore NOT claimed.** The pipeline itself (fetch, preview, download, ZIP in a worker) was exercised in a browser against a local test file server, not the Allsoft host.
- **Labelled demo fallback:** `src/demo/` generates stand-in files; it is opt-in per session via a button, and every place that shows or saves one says it is a demo.

| Condition | Behaviour |
|---|---|
| Row has no file URL | Preview/download disabled with a tooltip; page banner explains; ZIP skips it and reports the count |
| URL is not http(s) (`javascript:`, `data:`, …) | Rejected as `invalid-url`, never fetched or linked |
| Relative URL, no base configured | `relative-url`, unavailable |
| HTTP 401/403 | "The file server refused access" (the file host may want the `token` header: unverified) |
| HTTP 404/410 | "The file was not found on the server" |
| Network error / CORS | "could not be reached … or does not allow this site to read it". Preview/toast offer **Open in new tab**, which needs no CORS |
| Fetched bytes are not PDF/image | "Preview is not available for this file type"; download still offered |

**To finish this phase with a real login**
1. From the search response (dev panel on `/search`), tell me the field that holds the file URL (and file name, id).
2. Open one URL in a new tab, then run `fetch(url)` from the app's origin: report whether it loads, its `Content-Type`, and whether CORS blocks it.
3. Check whether the file host needs the `token` header (a 401/403 from the fetch).

---

## 14. Phase 6 (performance and resilience) status

No new endpoints. Everything below sits in front of the same five.

**Validation.** `src/schemas/api/responses.ts` holds Zod schemas for every response; `parseResponse` raises `ApiError('unexpected-response')` with only keys and types. The success bodies of validateOTP, search, saveDocumentEntry and documentTags have still **not been observed**, so the schemas are deliberately permissive about unknown extra keys and strict about the structure the adapters need.

**Page vs request (A-28).** The UI may show up to 1,000 rows per page. Each page is split into requests of `length ≤ 100` (`start` advanced accordingly), fetched four at a time, stopping early on a short page or the reported total. One failed chunk fails the page and cancels its siblings. If the server is found to accept larger lengths, raise `API_MAX_LENGTH` in `src/constants/search.ts`.

**Optimistic updates.** Upload only. `onMutate` adds a pending row (`pending: true`) to cached first-page results the new document would match, and adds new tag names to cached suggestion lists; `onError` removes exactly that; `onSettled` invalidates. Pending rows are never saved to IndexedDB, selected or zipped.

**Delete: not available.** There is no delete endpoint in the collection (§4.1). No delete UI or optimistic removal exists. If an endpoint appears, add a service function and a `useMutation` using the same `onMutate`/`onError`/`onSettled` pattern as `useUploadDocument` (remove the row from cached pages; restore on error).

**Tags.** There is no create/edit-tag endpoint (§4.3); tags are created implicitly by `saveDocumentEntry`. Optimistic tag handling therefore only updates cached suggestions (A-30).

**Offline cache policy.**

| Aspect | Value |
|---|---|
| Store | IndexedDB `dms-offline` (v1), object store `searchPages`, key = `[owner, request]` |
| Fallback trigger | `ApiError` kinds `network` and `timeout` only |
| TTL | 24 h (`SEARCH_CACHE_TTL_MS`) |
| Versioning | `CACHE_SCHEMA_VERSION = 1`; other versions are deleted on read |
| Scope | the signed-in mobile number; other owners' entries are ignored and deleted |
| Capacity | 30 entries; oldest pruned |
| Integrity | re-validated with Zod on read; malformed entries deleted |
| Clearing | on sign-out and on a cross-tab sign-out |

Cache failures (private mode, quota, blocked IndexedDB) never break search; they only disable the fallback. Uploads are not queued while offline: they fail with a retryable entry (A-29 covers ordering).

---

## 15. Phase 7 (final verification) status

**Live probes, 2026-12-15 (dummy values only).**

| Call | Result |
|---|---|
| `generateOTP` with an unregistered number | HTTP 200 `{"status":false,"data":"This Mobile Number is not yet Registered."}` |
| `validateOTP` with a wrong OTP | HTTP 200 `{"status":false,"message":"Error : Invalid OTP"}` |
| `searchDocumentEntry`, `documentTags`, `saveDocumentEntry` without or with an invalid token | HTTP 401 `{"message":"Un-Authorized Request.","status":false}` |
| CORS preflight from a `*.vercel.app` origin asking for `token,content-type` | HTTP 200, `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Headers: token,content-type` |

These match §1.1 and §8, and confirm that a Vercel-hosted app can call the API directly.

**Configuring the unverified token location.** `VALIDATE_OTP_TOKEN_PATH` is now fed by the optional
environment variable `VITE_VALIDATE_OTP_TOKEN_PATH` (a dot path such as `data.token`; validated in
`src/config/env.ts`). It is unset by default, and while unset the adapter still fails closed (A-1/A-2
are unchanged). This turns "edit a constant and rebuild" into "set a variable and redeploy"; it does
not guess the path.

**Local mock.** `scripts/mock-api.mjs` implements the five endpoints with **invented** response bodies so
the application can be exercised without a registered number (`npm run mock:api`, `npm run dev:mock`).
It is a development tool, is not part of the build, and proves nothing about the real response formats.

**Still needed from a real login** (unchanged): the `validateOTP` success body, the search row structure
(file URL, file name, id fields), whether the file host allows cross-origin reads without the `token`
header, the real `saveDocumentEntry` and `documentTags` success bodies, and the maximum accepted `length`.

**Assumptions added in Phase 6 (A-28 to A-30)** are listed in §5.

## 16. Phase 8 (optional AI features) status

No new Allsoft endpoint is used. Natural-language search produces the same `SearchFormValues` as the
form and goes through the unchanged `/searchDocumentEntry` request; OCR is entirely client-side.

**Same-origin function `POST /api/nl-search`** (ours, not Allsoft's; Vercel Function in `api/nl-search.ts`).
Request: `{ query (1..300), today (YYYY-MM-DD), heads: { Personal: string[], Professional: string[] } }`
with headers `content-type: application/json` and `token` (must be non-empty; it is not validated
against Allsoft). Response 200: `{ filters: { majorHead|null, minorHead|null, tags[], fromDate|null,
toDate|null, text|null } }`. Errors carry only a short code: 400 bad body, 401 no token, 403 other
origin, 413 too large, 415 not JSON, 429 rate limited, 502 upstream failed, 503 `GROQ_API_KEY` not set.
Upstream (Groq) text is never echoed. Request and response schemas are shared in
`src/schemas/naturalQuery.ts`; the function itself imports nothing from `src/`.

**Assumptions added**

- **A-31.** The API filters by document date; "uploaded" in a sentence is mapped to the document date.
- **A-32.** Whether several `tags` combine as AND or OR is unknown; the UI says so when a sentence has more than one.
- **A-33.** The `token` header sent to `/api/nl-search` is only a "signed-in" signal for rate limiting; it is not verified.
- **A-34.** Rate limiting is per function instance (in memory), so it limits abuse but is not a hard global quota.

## 17. Live API verification (2026-12-16)

Done with the user's registered mobile number, OTP from SMS, via curl (the same requests as the
Postman collection in `postman/`). Values below are masked or shortened; the token was not stored.
**No document was uploaded** to the real API: there is no delete endpoint, so a test document could
not be removed again.

### 17.1 Observed responses

| Endpoint | Real success body (shape) |
|---|---|
| `generateOTP` | `{ "status": true, "data": "OTP Sent on SMS and WhatsApp" }` |
| `validateOTP` | `{ "status": true, "data": { "token": "<297 chars>", "user_id": "<17 chars>", "user_name": "<12 chars>", "roles": [{ "id": 1, "role": "…", "role_slug": "…", "home": "…" }] } }` |
| `documentTags` (`term: ""`) | `{ "status": true, "data": [{ "id": "", "label": "" }, { "id": "2024", "label": "2024" }, …] }` (156 items, one blank) |
| `searchDocumentEntry` | `{ "status": true, "data": [row, …], "recordsTotal": 365, "recordsFiltered": 365 }` |

A search row:

```json
{
  "document_id": 25,
  "major_head": "Professional",
  "minor_head": "IT",
  "file_url": "https://allsoft-consulting.s3.ap-south-1.amazonaws.com/fileUploads/2024-02-26/<uuid>.jpg?X-Amz-Expires=1800&X-Amz-Algorithm=…&X-Amz-Signature=…",
  "document_date": "2024-02-01T00:00:00",
  "document_remarks": "test",
  "upload_time": "2024-02-26T16:14:33",
  "uploaded_by": "Sagar",
  "total_count": 365
}
```

### 17.2 Search filters

| Request | Result |
|---|---|
| `major_head: "Professional"` | 99 of 365 |
| `major_head: "Professional", minor_head: "IT"` | 24 |
| `tags: [{ "tag_name": "2024" }]` | 63 |
| `from_date: "01-02-2024", to_date: "12-02-2024"` (DD-MM-YYYY) | **0** |
| `from_date: "2024-02-01", to_date: "2024-02-12"` (YYYY-MM-DD) | 32 |
| `length: 1000` | all 365 rows in one response |

### 17.3 Files

* `file_url` is a pre-signed S3 URL, valid for 30 minutes (`X-Amz-Expires=1800`).
* `GET` with an `Origin` header returns 200 but **no `Access-Control-Allow-Origin`**; the `OPTIONS`
  preflight returns 403. A browser on the Vercel origin therefore cannot read the bytes.
* `Content-Type` is not reliable (`image/jpg` for a PNG); the app decides the type from the bytes.
* Without the signature the bucket answers 403.

### 17.4 Changes made from these findings

| Finding | Change |
|---|---|
| Tags are `{ id, label }` | `tagItemSchema` (`src/schemas/api/responses.ts`) accepts `{ label }` as well as strings and `{ tag_name }`, and reduces each item to its name; blank labels are dropped |
| Search dates are `YYYY-MM-DD` | `formatSearchDate` (`src/utils/date.ts`) for `from_date`/`to_date`, request schema updated; upload `document_date` stays `DD-MM-YYYY` (the Postman example; stored dates match it) |
| Files have no CORS | `proxiedFileUrl` (`src/services/fileSource.ts`) rewrites URLs on the bucket to `/file-proxy/…` on the app origin; `vercel.json` and `vite.config.ts` forward that prefix to the bucket, signature unchanged. Checked locally through `vite preview`: three real files (JPEG and PNG) came back byte-for-byte; an unsigned path gave 403 |
| Expired links give 403 | The 401/403 file error now says links expire 30 minutes after a search and asks to search again |
| Token location | `data.token` is the default of `VITE_VALIDATE_OTP_TOKEN_PATH` (`src/config/env.ts`); the fail-closed "format not verified" branch was removed. A reply without a token gives a clear message (request a new OTP) plus the masked structure |
| Row keys | Defaults `document_id` and `file_url` for `VITE_SEARCH_ID_KEY` / `VITE_SEARCH_FILE_URL_KEY`; no file-name key exists, the name comes from the URL |
| Server messages | The `"Error : "` prefix of messages such as `"Error : Invalid OTP"` is dropped before display |

### 17.4a Result order (2026-12-16)

The search endpoint has no sort option and returns documents **oldest first** (a new upload landed on
the last page). `searchDocuments` (`src/services/searchService.ts`) therefore reads page `n` of size `s`
from the end: a one-row request (`start: 0, length: 1`) gives `recordsFiltered` (`total`), then rows
`total - n*s` … `total - (n-1)*s` are fetched and reversed (`src/lib/newestFirst.ts`, which also orders by
`upload_time`, then numeric `document_id`, when every row has them). Without a reported total the
server's own order is used. Assumption: the server order is oldest-first (insertion order); if it ever
changes, only `searchDocuments` and `newestFirst` need to change. The dashboard count uses
`fetchSearchPage` (no reversal); "recent documents" and "Download all" use `searchDocuments`.

### 17.5 Still open

* **Upload against the real API** has not been sent (see above), so the `saveDocumentEntry` success
  body and whether `user_id` should be the mobile number (current), `data.user_id` or
  `data.user_name` are unconfirmed.
* The Vercel rewrite to S3 has been checked only through the equivalent Vite proxy; check one
  preview on the deployed site.
* Rows carry no tags, so the results table cannot show them.
* Delete: no endpoint.
