# Document Management System (DMS) — Frontend

React + TypeScript frontend for the Allsoft Document Management System assignment.
Users sign in with a mobile OTP, upload and tag documents, search and filter them,
preview PDFs and images, and download files individually or as a ZIP.

> **Status: Phase 3 (document upload).** Layout, routing, design system, OTP login flow,
> protected routes, the document upload form and the static admin demo are in place. Search,
> preview/download and the advanced features are **not yet connected** and are marked
> "Interface preview" in the UI.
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
- Upload sends `multipart/form-data` (`file` + a JSON-string `data` field) to `POST /saveDocumentEntry` with the `token` header, shows progress, supports cancel, blocks duplicate submissions, and resets the form on success. Entries are kept on failure.
- Success invalidates the `documents` and `tags` query caches.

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
