# Subhak Real Estate CRM — Phase 1 Checklist & Audit

Audit Date: 2026-12-21  
Development Partner: VOYAGER  
Repository: `https://github.com/jharajiv315/SHUBAM-crm`

## Classification Key
- **Verified functional**: Implemented end-to-end (frontend + backend + DB) and verified by automated checks/browser inspection.
- **Partially functional**: Implemented and working for core Phase 1 scope, with documented boundaries or partial test coverage.
- **Simulated**: Local Phase 1 simulation only (no external Meta/LLM/billing API calls).
- **Frontend only**: UI exists without external backend worker/integration.
- **Missing**: Not implemented in Phase 1 (deferred or pending setup).
- **Broken**: Failing behavior discovered during audit.
- **Unverified**: Implemented or configured, awaiting live external credentials or manual testing.

---

## 1. All 25 Screens

| # | Screen | Status | Priority | Verification Criteria |
|---|---|---|---|---|
| 01 | Sign-in | Verified functional | P0 | Email/password login, password visibility toggle, rate limiting, HTTP-only session cookie, error feedback |
| 02 | Workspace overview (Admin) | Verified functional | P0 | DB-derived KPIs, selectable trend period (`7/30/90d`), Needs attention links, Recent leads, Team summary, CSV export |
| 03 | My workspace (Employee) | Verified functional | P0 | Employee-scoped KPIs, Next actions queue, personal lead activity, Admin employee switcher |
| 04 | WhatsApp connection | Simulated | P1 | Local connection toggle, simulated provider/verification fields, local template sync timestamp |
| 05 | Shared inbox | Verified functional (local) / Simulated (external) | P0 | Searchable customer threads, message history, local outbound reply, validated JPG/PNG/PDF attachment (<=1 MB), template insert, AI/human handover |
| 06 | Customers | Verified functional | P0 | Create/edit/archive/bulk-archive, search, stage filter, name/recent sort, pagination, column toggles, CSV/XLSX mapped import |
| 07 | Customer profile | Verified functional | P0 | Contact & preference sheet, consent toggle, ownership assignment, timeline, Note/Call/Follow-up/Visit/Message actions, property match link |
| 08 | Lead pipeline | Verified functional | P0 | Board & Table views, drag-and-drop stage updates, keyboard-accessible `Change stage` modal, required loss reason for `Lost` |
| 09 | Property inventory | Verified functional | P1 | Grid & Table views, multi-facet filters, selected card detail panel, add/edit/archive property |
| 10 | Property matching | Verified functional | P1 | Customer-to-property & property-to-customer matching, deterministic 100-pt factor breakdown, admin-editable weights |
| 11 | AI replies | Simulated | P1 | Enable/pause assistant, greeting & preferences persistence, deterministic CRM-record reply preview, takeover check, preview history |
| 12 | Campaigns | Verified functional (local) / Simulated (delivery) | P1 | 4-step draft wizard, audience filters, consent/opt-out exclusion, employee scope, admin approval, scheduling, simulated delivery & daily cap |
| 13 | Templates | Verified functional (local) | P1 | Create/edit local templates, category/language/header/body/footer, `{{name}}` variable preview in inbox & campaigns |
| 14 | Follow-ups | Verified functional | P0 | Create/reschedule/complete, overdue detection & reminder banner, Today/Upcoming/Overdue/Completed buckets, employee/customer filters |
| 15 | Site visits | Verified functional | P0 | Agenda/Week/Month calendar views, property selection, per-employee timestamp conflict check, completion auto-creates follow-up |
| 16 | Employees | Verified functional | P0 | Create/edit/activate/deactivate, 10-employee account limit, active-lead reassignment guard before deactivation |
| 17 | Lead sources | Verified functional | P1 | Date range (`7/30/90/365d`), source counts, hot leads, conversion rate, filtered customer list |
| 18 | Team performance | Verified functional | P1 | Sortable 12-metric employee table (assigned, calls, completed follow-ups, visits, conversions, lost, avg response) |
| 19 | Campaign analytics | Verified functional (local) / Simulated (metrics) | P1 | Campaign KPIs, performance table with template/excluded/delivered, location & status breakdowns |
| 20 | Message usage | Simulated | P1 | Daily broadcast quota vs cap/warning threshold, 1-to-1 vs broadcast channel volume, demo cost governance, activity log |
| 21 | Reactivation | Verified functional | P2 | Inactive (>14d) and Lost leads, consent status pill, top available property match, pre-filled campaign draft |
| 22 | Response monitoring | Verified functional | P1 | First employee call/outbound reply timing, configurable SLA comparison (`Pending`/`Responded`/`Overdue`), reassignment action |
| 23 | Lost leads | Verified functional | P1 | Date range, loss reason bar breakdown, location/employee distribution, lost customer records |
| 24 | Company settings | Verified functional | P1 | Company name, contact email, address, lead sources, reminders, PNG/JPEG logo (<=200 KB), daily cap & warning threshold, profile edit |
| 25 | Permissions | Verified functional | P1 | Employee campaign draft toggle, first-response SLA config, inactive Phase 1 round-robin indicator, audit history timeline |

---

## 2. Infrastructure, Security & Architecture Checklist

| Area | Requirement | Status | Priority | Verification Criteria |
|---|---|---|---|---|
| Database | Prisma schema & SQL migration (`0001_foundation`) | Verified functional | P0 | `companies`, `users`, `sessions`, `customers`, `records` with FKs, indexes, and `unique(company, phone)` |
| Database | Local offline PGlite fallback | Verified functional | P0 | `npm run dev` and `npm test` run isolated PGlite databases without external DB |
| Database | Supabase Free (Mumbai) Postgres connectivity | Partially functional (Unverified live) | P0 | `DATABASE_URL` + `DIRECT_URL` + `prisma generate` configured; awaiting live Supabase project credentials |
| Storage | Private storage bucket & file validation adapter | Partially functional | P1 | Server validates MIME types & byte limits; `server/storage.mjs` supports Supabase Storage private bucket when configured, with local DB fallback |
| Auth | HTTP-only session cookie + `scryptSync` + rate limit | Verified functional | P0 | 15 attempts / 10 min limit, `timingSafeEqual`, 8h DB session expiry, logout revocation |
| Auth | Role-based access & employee isolation | Verified functional | P0 | `GET /api/workspace` and `POST /api/action` enforce company & owner scope; reassignment revokes prior employee access immediately |
| Security | Normalized Indian mobile deduplication | Verified functional | P0 | `+91` and 10-digit numbers normalize to same phone; `409` on duplicate; CSV/XLSX import skips duplicates |
| Security | Campaign consent & employee audience scope | Verified functional | P0 | Opted-out contacts excluded; employee drafts restricted to assigned consenting leads |
| Adapters | Reusable Meta & AI service adapters | Verified functional (simulated) | P1 | `server/adapters.mjs` isolates simulated WhatsApp & AI operations for Phase 2 swap |
| Hosting | Free Vercel deployment configuration | Partially functional (Unverified live) | P1 | `vercel.json` + `api/index.mjs` + lazy `seed()`; requires `DEMO_PASSWORD` (and `DATABASE_URL` for persistence) in Vercel Env Vars |
| Deferred | Live Meta WhatsApp Cloud API, external AI, background workers, AWS hosting/S3 | Missing (Phase 2) | P2 | Explicitly out of Phase 1 scope; adapter interfaces prepared |
