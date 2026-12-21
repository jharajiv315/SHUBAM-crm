# Subhak Real Estate CRM

Subhak is a local Phase 1 sales workspace for a single real estate company. The browser talks to an Express API that persists records in PostgreSQL. The default Windows setup uses embedded PostgreSQL via PGlite. A separate PostgreSQL server can be configured through DATABASE_URL.

## Open the workspace

The local address is http://127.0.0.1:4173. Use admin@subhak.example for the administrator or rohan@subhak.example for an employee. The first-run seed uses DEMO_PASSWORD from the local .env file. Changing that variable later does not reset existing accounts. Development seed accounts share an initial demo password. The interface derives roles from the authenticated account.

For a fresh checkout, use Node 24 and PowerShell from the repository root.

```powershell
npm.cmd ci
Copy-Item .env.example .env
notepad .env
# Set DEMO_PASSWORD in .env before first launch.
npm.cmd run dev
```

First launch creates the schema, then seeds 1 administrator, 5 employees, 60 customers, 20 properties, 25 follow-ups, 12 visits, 10 conversations and 5 campaign drafts in one transaction. Subsequent launches preserve edits. The embedded database lives under .data/postgres. Run one server process per embedded database. The local application binds to loopback. Existing workspaces with a .env file are ready to launch.

## Database and verification

To use an external PostgreSQL instance, set DATABASE_URL to an empty development database created for Subhak. The Prisma schema and SQL migration are in prisma/. The embedded runtime applies the same initial SQL. Database queries use parameter binding. External sign-in uses Prisma Client and multi-record operations use PostgreSQL transactions.

```powershell
npx.cmd prisma generate
npm.cmd run migrate
npm.cmd run seed
npm.cmd run dev
```

Use the following commands from the root to verify changes.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd test
```

The test suite builds the application, starts an isolated server on port 4197 with its own database, checks the three viewport sizes, and exercises browser and API workflows. It writes screenshots under qa/screenshots and leaves the test database under .data/qa-* for inspection. CHROMIUM_PATH can point to an existing Chromium executable. A static build can be served locally by setting SERVE_BUILD=1 before running the normal start command.

## Workflow and API

- POST /api/login accepts email and password. The server issues an expiring HTTP-only session cookie. POST /api/logout revokes the server session.
- GET /api/workspace returns the authenticated user, staff, customers, settings and records available to that user. Assignment changes affect the next API read or write.
- POST /api/action accepts an action, optional record id, optional customer id and a values object. Successful operations return an ok flag. Errors include a readable error message and an HTTP status.
- Customer actions cover creation, editing, assignment, loss reasons, consent, archive, bulk archive and transactional import. CSV/XLSX import maps source columns and skips duplicates within the company. Ten-digit Indian numbers and the +91 prefix normalize to the same contact. Imported contacts start without marketing consent.
- Activity actions include Note, Call, Message, Follow-up, Visit and handover. Completing a visit creates a follow-up. A scheduled visit checks the assigned employee's other visits at that timestamp.
- Property, Template and Campaign actions create or update records. Campaign audience selection checks consent and employee scope. Approval, scheduling and delivery are separate administrator actions. Delivery rechecks consent and assignment and enforces the daily cap across campaigns.
- The settings action validates shared settings, the warning threshold, and matching weights. Employee management enforces a ten-employee limit and requires reassignment before deactivation. Significant operations appear in the audit history.
- The demo inbox stores local messages and supported image/PDF attachments. Simulated campaign delivery records totals. External WhatsApp, LLM calls, notifications, charges and payments are disabled.

## Matching rules

Available properties receive up to 30 points for fitting the maximum budget, 25 for location, 15 for bedroom count, 10 for property type, 10 for possession and 10 for amenities. Budget is inclusive. Location, type and possession use case-insensitive equality. Amenity points are proportional to requested amenities present. Missing information receives zero for that factor, with no redistribution. The displayed result includes the score and each factor. Administrators can change weights only if they total 100.

## Documentation

- [Phase 1 Audit & Checklist](docs/PHASE_1_CHECKLIST.md)
- [Supabase, Storage & Free Deployment Guide](docs/SUPABASE_AND_DEPLOYMENT.md)
- [API Reference](docs/API.md)
- [Screen Coverage & Limitations](qa/SCREENS.md)

The written brief supplied the emerald palette, editorial typography and screen requirements. Dashboard values and reports come from saved records. Property photographs are illustrative Unsplash images, reused across fictional listings. The local filenames preserve the original images.unsplash.com photo identifiers. The source dashboard reference image was unavailable.

## Phase 2

The next integration work covers Meta onboarding and webhooks, provider-confirmed delivery receipts, template synchronization, external AI, asynchronous scheduling, notification workers and actual usage pricing. A deployment also needs a separately tested production PostgreSQL setup, credential provisioning, HTTPS, monitoring and backups.

