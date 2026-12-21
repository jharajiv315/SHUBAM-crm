# Supabase Free, Storage & Free Deployment Guide

Development Partner: VOYAGER  
Target Phase: Phase 1 (Zero Paid Infrastructure)

---

## 1. Supabase Free Setup (Mumbai Region)

1. Create a free Supabase project at `https://supabase.com` and select **South Asia (Mumbai — `ap-south-1`)** as the database region.
2. Under **Project Settings → Database → Connection string**:
   - **Transaction pooler (`DATABASE_URL`)**: Port `6543` with `?pgbouncer=true` (used by Express/Prisma at runtime).
   - **Direct connection (`DIRECT_URL`)**: Port `5432` (used by `prisma migrate deploy` in [prisma.config.ts](file:///d:/VOYAGER_REAL_ESTATE/prisma.config.ts)).
3. Copy `.env.example` to `.env` (for local) or add the variables in your hosting dashboard:
   ```env
   DEMO_PASSWORD=<strong-demo-password>
   DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true
   DIRECT_URL=postgresql://postgres:<password>@db.<ref>.supabase.co:5432/postgres
   ```
4. Apply the schema and seed demo records from PowerShell:
   ```powershell
   npx.cmd prisma generate
   npm.cmd run migrate
   npm.cmd run seed
   ```

---

## 2. Private Supabase Storage Setup

1. In Supabase **Storage**, create a **private** bucket named `subhak-private` (do **not** mark it public).
2. Add the server-side credentials to `.env` / Vercel Environment Variables (never expose `SUPABASE_SERVICE_ROLE_KEY` to the browser):
   ```env
   SUPABASE_URL=https://<ref>.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
   SUPABASE_STORAGE_BUCKET=subhak-private
   ```
3. **Authorization & Validation**:
   - [app.mjs](file:///d:/VOYAGER_REAL_ESTATE/server/app.mjs) validates MIME types (`image/jpeg`, `image/png`, `application/pdf`) and size (`<= 1 MB` for inbox attachments, `<= 200 KB` for company logos).
   - [storage.mjs](file:///d:/VOYAGER_REAL_ESTATE/server/storage.mjs) uploads objects into `${company}/inbox/${customerId}/...` and issues short-lived signed URLs (`120s`) only through `GET /api/attachment/:id` after verifying the user's session, company, and employee lead ownership.
   - When `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are unset (offline/PGlite mode), validated attachments fall back to local PostgreSQL `jsonb` storage.

---

## 3. Free Hosting on Vercel (Development / Demo)

1. Push the repository to GitHub (`https://github.com/jharajiv315/SHUBAM-crm`).
2. Import the repository into Vercel. [vercel.json](file:///d:/VOYAGER_REAL_ESTATE/vercel.json) configures:
   - Build command: `npx prisma generate && npm run build`
   - Output directory: `dist`
   - API rewrite: `/api/(.*)` → `/api/index.mjs`
3. Add **Environment Variables** in Vercel:
   - `DEMO_PASSWORD` *(required)*
   - `DATABASE_URL` *(recommended: Supabase Transaction Pooler URI)*
   - `DIRECT_URL` *(optional if running migrations locally)*
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET` *(optional for private file storage)*
4. **Free-Tier Limitations**:
   - Serverless functions experience cold starts after inactivity.
   - Supabase Free pauses inactive projects after 7 days of zero traffic.
   - Without `DATABASE_URL`, Vercel falls back to ephemeral `/tmp/subhak-pg` (data resets on cold starts).
   - Free development hosting is for demonstration/QA only; do not onboard real customer PII until production infrastructure, backups, and compliance controls are provisioned.

---

## 4. Database Export & Recovery

- **Logical export (Supabase / PostgreSQL)**:
  ```powershell
  pg_dump "$env:DIRECT_URL" --format=custom --no-owner --file=subhak-backup.dump
  ```
- **Restore**:
  ```powershell
  pg_restore --dbname="$env:DIRECT_URL" --clean --if-exists --no-owner subhak-backup.dump
  ```
- **In-app CSV export**: Administrators can export visible customer records from **Overview**, **My workspace**, or **Customers** (`Export` button); all exports are logged to the `Audit` timeline.
- **Local embedded PGlite backup**: Stop the local server first (`Ctrl+C`), then copy `.data/postgres` to a backup folder.

---

## 5. Simulated Features vs Real Persistence

- **Real & Persistent**: Auth/sessions, role & owner isolation, customers, normalized phone deduplication, CSV/XLSX import, pipeline stages, properties, deterministic matching & weights, follow-ups, site visits & conflict checks, employees (10-account cap), analytics, settings, and audit logs.
- **Simulated in Phase 1** (via [adapters.mjs](file:///d:/VOYAGER_REAL_ESTATE/server/adapters.mjs)):
  - WhatsApp Business connection status & local template sync
  - Shared inbox outbound replies & AI assistant reply previews
  - Campaign `Simulated delivery` counters, daily cap enforcement, and demo billing breakdowns
  - Round-robin assignment (marked inactive in **Permissions**; manual assignment is active)

---

## 6. Phase 2 & AWS Mumbai Migration Roadmap

1. **Database & Storage Portability**: Keep standard PostgreSQL + Prisma schema (`prisma/schema.prisma`) and swap `DATABASE_URL` to **AWS RDS PostgreSQL (`ap-south-1` Mumbai)**. Swap `server/storage.mjs` from Supabase Storage REST to **AWS S3 (`ap-south-1`)** presigned URLs.
2. **Application & Workers**: Move Express API to **AWS ECS Fargate / EC2** behind ALB + HTTPS, and add **SQS / BullMQ** workers for scheduled campaign delivery, SLA breach alerts, and retry queues.
3. **External Integrations**: Replace `whatsappAdapter` in [adapters.mjs](file:///d:/VOYAGER_REAL_ESTATE/server/adapters.mjs) with Meta WhatsApp Cloud API webhooks + template sync, and replace `aiAdapter` with external LLM orchestration + human-handover escalation.
4. **Production Hardening**: Automated daily RDS snapshots, CloudWatch alarms, WAF rate limiting, Secrets Manager, and DPDP/GDPR consent audit exports.
