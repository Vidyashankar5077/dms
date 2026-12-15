# Document Management System (DMS) — Frontend

React + TypeScript frontend for the Allsoft Document Management System assignment.
Users sign in with a mobile OTP, upload and tag documents, search and filter them,
preview PDFs and images, and download files individually or as a ZIP.

> **Status: Phase 1 (project foundation).** Layout, routing, design system and page UIs
> are in place. OTP login, upload, search, preview/download and the advanced features are
> **not yet connected** and are marked "Interface preview" in the UI.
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

### Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check (`tsc -b`) and create a production build in `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Lint with oxlint |

## Project structure

```
src/
  components/  ui (shadcn) · common · layout · upload · search · documents
  pages/       route-level screens
  routes/      router configuration
  services/    Axios client (and, later, one module per endpoint)
  schemas/     Zod schemas for forms (and, later, API payloads)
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
