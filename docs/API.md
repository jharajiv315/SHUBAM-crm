# Subhak Real Estate CRM — API Reference

All endpoints live under `/api`. Responses are JSON with `Cache-Control: no-store`.

---

## Authentication

### `POST /api/login`
Authenticates an active user (`email`, `password`) using `scryptSync` + `timingSafeEqual`.
- **Rate limit**: 15 failed attempts per IP within 10 minutes (`429`).
- **Response (`200`)**: `{ "ok": true }` and sets `sid` HTTP-only, `SameSite=Strict` cookie (`8h` expiry, `Secure` in production).
- **Errors**: `401` invalid credentials or inactive user.

### `POST /api/logout`
Revokes the current session row in `sessions` and clears the `sid` cookie (`200 { "ok": true }`).

---

## Workspace & Attachments (Authenticated)

All routes below require a valid `sid` cookie (`401` when unauthenticated) and verify `Origin` matches `Host` on `POST` (`403` on mismatch).

### `GET /api/workspace`
Returns the authenticated user's scoped workspace:
- `user`: `{ id, company, name, email, role }`
- `customers`: Non-archived company customers (Admins see all; Employees see only `owner = user.id`).
- `records`: Scoped activities, properties, templates, and campaigns (Employee campaign `recipients` are filtered to their own assigned customers; `Audit` logs are Admin-only).
- `staff`: Company users (Admins see all; Employees see only themselves).
- `settings`: Company configuration object.

### `GET /api/attachment/:id`
Authorized download for a `Message` attachment.
- Verifies company match and Employee ownership (`c.owner === user.id`).
- Serves decoded local data or redirects (`302`) to a short-lived signed Supabase Storage URL.
- **Errors**: `404` if missing or unauthorized.

---

## Mutations: `POST /api/action`

Body: `{ "action": string, "id"?: string, "customer"?: string, "values"?: object }`

| Action | Role | Description & Validation |
|---|---|---|
| `customer` | Admin (create/reassign) / Owner (update) | Create or edit customer. Normalizes `+91`/10-digit mobile (`409` on duplicate). Requires `lossReason` when `stage === "Lost"`. Logs `Activity`. |
| `archive` | Admin | Archives a single customer (`archived = true`). |
| `bulkArchive` | Admin | Archives 1–1,000 company customer IDs in one transaction. |
| `import` | Admin | Imports 1–1,000 mapped rows (`name`, `phone`, `location`), normalizes phone, skips duplicates, defaults `consent: false`. |
| `Note`, `Call`, `Message`, `Follow-up`, `Visit` | Admin or assigned Employee | Creates or edits customer timeline records. `Message` validates JPG/PNG/PDF `<= 1 MB`. `Visit` checks per-employee timestamp conflicts (`409`) and auto-creates a `Follow-up` when marked `Completed`. |
| `handover` | Admin or assigned Employee | Toggles `human` handling flag on customer conversation. |
| `Property` | Admin | Creates or updates property listing (`price > 0`, `bhk > 0`). |
| `retireProperty` | Admin | Marks property `availability = "Archived"`. |
| `Template` | Admin | Creates or edits local WhatsApp template (`Demo approved`). |
| `Campaign` | Admin or Employee (if `employeeDrafts`) | Creates/updates `Draft` campaign. Filters `recipients` to consented customers within caller's scope and records `excluded` count. |
| `campaignStatus` | Admin | Transitions campaign (`Approved`, `Scheduled`, `Simulated delivery`, `Paused`, `Cancelled`). Enforces future schedule, daily cap (`409`), and consent re-check. |
| `syncTemplates` | Admin | Updates `settings.lastSync` via `whatsappAdapter` (`409` if disconnected). |
| `previewAI` | Admin | Logs deterministic `AI preview` via `aiAdapter` (`409` if assistant paused or `human` active). |
| `employee` | Admin | Creates employee (max 10 per company, `409`) or edits/deactivates (`409` if leads still assigned; revokes sessions on deactivation). |
| `settings` | Admin | Updates company settings, logo (`<= 200 KB`), `warning <= cap`, `sla > 0`, and 6 `weights` totaling `100` (`400` otherwise). |
| `profile` | Any authenticated | Updates caller's display `name`. |
| `export` | Admin | Records `Audit` entry for CSV export (`403` for Employees). |
