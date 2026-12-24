import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { randomUUID, randomBytes, scryptSync } from "node:crypto";
import {
  toDbStage,
  toDbPriority,
  toDbType,
  toDbPossession,
  toDbIntent,
  toDbAvailability,
  toDbCategory,
} from "./mappers.mjs";

export const id = randomUUID;
export const hash = (pw, s = randomBytes(16).toString("hex")) =>
  s + ":" + scryptSync(pw, s, 64).toString("hex");

export const COMPANY_ID = "00000000-0000-4000-8000-000000000099";
export const staffUuid = (i) =>
  `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
export const customerUuid = (i) =>
  `00000000-0000-4000-a000-${String(i).padStart(12, "0")}`;

const dataDir =
  process.env.DATA_DIR ||
  (process.env.VERCEL ? "/tmp/subhak-pg" : ".data/postgres");
let embedded = null;
let prisma = null;
let pool = null;
let connectPromise = null;
let seedPromise = null;

function connect() {
  if (!connectPromise) {
    connectPromise = (async () => {
      if (!process.env.DATABASE_URL) {
        await mkdir(dataDir, { recursive: true });
        embedded = new PGlite(dataDir);
        pool = embedded;
      } else {
        const { PrismaClient } = await import("@prisma/client");
        const { PrismaPg } = await import("@prisma/adapter-pg");
        prisma = new PrismaClient({
          adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
        });
        pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
      }
      let schema;
      try {
        schema = await readFile(
          new URL(
            "../prisma/migrations/0001_foundation/migration.sql",
            import.meta.url,
          ),
          "utf8",
        );
      } catch {
        schema = await readFile(
          path.join(
            process.cwd(),
            "prisma/migrations/0001_foundation/migration.sql",
          ),
          "utf8",
        );
      }
      if (embedded) await embedded.exec(schema);
      else await pool.query(schema);
    })().catch((e) => {
      connectPromise = null;
      pool = null;
      embedded = null;
      prisma = null;
      throw e;
    });
  }
  return connectPromise;
}

export const findLogin = async (email) => {
  await connect();
  return prisma
    ? prisma.user.findFirst({
        where: { email: { equals: email, mode: "insensitive" }, active: true },
      })
    : (
        await query("select * from users where lower(email)=$1 and active", [
          email,
        ])
      )[0];
};

export const query = async (sql, args = []) => {
  await connect();
  return (await pool.query(sql, args)).rows;
};

export async function tx(fn) {
  await connect();
  if (embedded)
    return embedded.transaction((t) =>
      fn(async (s, a = []) => (await t.query(s, a)).rows),
    );
  const c = await pool.connect();
  try {
    await c.query("begin");
    const result = await fn(async (s, a = []) => (await c.query(s, a)).rows);
    await c.query("commit");
    return result;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}

export const stages = [
  "New",
  "Contacted",
  "Interested",
  "Site Visit",
  "Negotiation",
  "Converted",
  "Lost",
  "Not Interested",
];
export const locations = [
  "Thane",
  "Powai",
  "Navi Mumbai",
  "Andheri",
  "Borivali",
  "Mira Road",
  "Kandivali",
  "Mumbai",
];
export const settings = {
  name: "Subhak Real Estate",
  timezone: "Asia/Kolkata",
  currency: "INR",
  cap: 500,
  warning: 450,
  sla: 60,
  greeting: "Hello! Which location are you considering?",
  ai: true,
  connected: false,
  weights: [30, 25, 15, 10, 10, 10],
  employeeDrafts: true,
  reminders: true,
  sources: "Website,Referral,Walk-in,WhatsApp,Employee,Other",
};

const day = (n, extraHours = 0) =>
  new Date(Date.now() + n * 86400000 + extraHours * 3600000).toISOString();

export function seed() {
  if (!seedPromise) {
    seedPromise = (async () => {
      await connect();
      if ((await query("select id from companies limit 1")).length) return;
      const password = process.env.DEMO_PASSWORD;
      if (!password) throw Error("Set DEMO_PASSWORD before first start");
      await tx(async (q) => {
        await q(
          `insert into companies(
            id, slug, name, timezone, currency, lead_sources,
            daily_campaign_cap, daily_warning_threshold, first_response_sla_min,
            employee_drafts_enabled, reminders_enabled, whatsapp_connected,
            ai_enabled, ai_greeting, matching_weights
          ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb)`,
          [
            COMPANY_ID,
            "subhak",
            settings.name,
            settings.timezone,
            settings.currency,
            settings.sources.split(","),
            settings.cap,
            settings.warning,
            settings.sla,
            settings.employeeDrafts,
            settings.reminders,
            settings.connected,
            settings.ai,
            settings.greeting,
            JSON.stringify(settings.weights),
          ],
        );

        const staff = [
          "Ananya Rao",
          "Rohan Shah",
          "Meera Kulkarni",
          "Kabir Desai",
          "Isha Joshi",
          "Aman Mehta",
        ];
        for (const [i, name] of staff.entries()) {
          const uid = staffUuid(i);
          const isAdmin = i === 0;
          await q(
            "insert into users(id,company_id,email,name,role,password_hash,active) values($1,$2,$3,$4,$5,$6,$7)",
            [
              uid,
              COMPANY_ID,
              (i ? name.split(" ")[0].toLowerCase() : "admin") +
                "@subhak.example",
              name,
              isAdmin ? "ADMIN" : "EMPLOYEE",
              hash(password),
              true,
            ],
          );
          await q(
            `insert into user_permissions(
              user_id, company_id, can_view_unassigned_leads,
              can_manage_properties, can_create_campaigns,
              can_export_reports, can_take_over_ai
            ) values($1,$2,$3,$4,$5,$6,$7)`,
            [uid, COMPANY_ID, isAdmin, isAdmin, true, isAdmin, true],
          );
        }

        const adminId = staffUuid(0);
        const props = [];
        for (let i = 0; i < 20; i++) {
          const pid = id();
          const name =
            ["Aster", "Westhaven", "Pinecrest", "Lakeview", "Saffron"][i % 5] +
            " " +
            ["Residences", "Court", "Terraces", "Heights"][Math.floor(i / 5)];
          await q(
            `insert into properties(
              id, company_id, code, name, location, price, bhk,
              property_type, intent, possession, availability, amenities, created_by_id
            ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
            [
              pid,
              COMPANY_ID,
              `PROP-${String(i + 1).padStart(3, "0")}`,
              name,
              locations[i % 8],
              4500000 + i * 490000,
              1 + (i % 4),
              toDbType("Apartment"),
              toDbIntent("Buy"),
              toDbPossession(i % 2 ? "Under construction" : "Ready"),
              toDbAvailability("Available"),
              ["Parking", "Garden"],
              adminId,
            ],
          );
          props.push(pid);
        }

        for (let i = 0; i < 60; i++) {
          const cid = customerUuid(i);
          const owner = i % 11 ? staffUuid(1 + (i % 5)) : null;
          const fullName =
            [
              "Aarav",
              "Diya",
              "Vivaan",
              "Anika",
              "Arjun",
              "Sana",
              "Riya",
              "Dev",
              "Tara",
              "Neil",
            ][i % 10] +
            " " +
            ["Kapoor", "Patel", "Sharma", "Bhat", "Naik", "Sethi"][
              Math.floor(i / 10)
            ];
          const location = locations[i % 8];
          const budget = 5000000 + (i % 18) * 500000;
          const bhk = 1 + (i % 4);
          const priorityLabel = ["Normal", "Hot", "High"][i % 3];
          const { priority, priority_score } = toDbPriority(priorityLabel);
          const source = [
            "Website",
            "Referral",
            "Walk-in",
            "WhatsApp",
            "Employee",
          ][i % 5];
          const stageLabel = stages[i % 8];
          const dbStage = toDbStage(stageLabel);
          const lossReason = dbStage === "LOST" ? "Budget issue" : null;
          const consented = i % 4 !== 0;
          const consentStatus = consented ? "OPTED_IN" : "UNKNOWN";
          const createdAt = day(-Math.floor(i * 0.51));
          const phone = "000000" + String(i).padStart(4, "0");

          await q(
            `insert into customers(
              id, company_id, owner_id, full_name, phone, budget,
              preferred_location, bhk, property_type, possession_pref, intent,
              amenities, lead_source, stage, priority, priority_score,
              loss_reason, consent_status, consent_recorded_at,
              first_enquiry_at, created_at
            ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
            [
              cid,
              COMPANY_ID,
              owner,
              fullName,
              phone,
              budget,
              location,
              bhk,
              "APARTMENT",
              "READY",
              "BUY",
              ["Parking"],
              source,
              dbStage,
              priority,
              priority_score,
              lossReason,
              consentStatus,
              consented ? createdAt : null,
              createdAt,
              createdAt,
            ],
          );

          if (owner) {
            await q(
              `insert into lead_assignments(
                id, company_id, customer_id, from_user_id, to_user_id, assigned_by_id, method, assigned_at
              ) values($1,$2,$3,$4,$5,$6,$7,$8)`,
              [id(), COMPANY_ID, cid, null, owner, adminId, "IMPORT", createdAt],
            );
          }

          if (i < 25) {
            await q(
              `insert into follow_ups(
                id, company_id, customer_id, assigned_to_id, created_by_id,
                kind, title, due_at, status
              ) values($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
              [
                id(),
                COMPANY_ID,
                cid,
                owner || adminId,
                owner || adminId,
                "GENERAL",
                "Confirm property preferences",
                day((i % 10) - 3),
                "OPEN",
              ],
            );
          }

          if (i < 12) {
            await q(
              `insert into site_visits(
                id, company_id, customer_id, property_id, assigned_to_id,
                created_by_id, scheduled_at, status, notes
              ) values($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
              [
                id(),
                COMPANY_ID,
                cid,
                props[i],
                owner || adminId,
                owner || adminId,
                day(i % 6, i + 1),
                "SCHEDULED",
                "Property walkthrough",
              ],
            );
          }

          if (i < 10) {
            await q(
              `insert into demo_messages(
                id, company_id, customer_id, author_id, direction, body
              ) values($1,$2,$3,$4,$5,$6)`,
              [
                id(),
                COMPANY_ID,
                cid,
                owner || adminId,
                "INBOUND",
                `Could you share available homes in ${location}?`,
              ],
            );
          }

          if (i % 3 === 1) {
            await q(
              `insert into customer_activities(
                id, company_id, customer_id, author_id, type, summary
              ) values($1,$2,$3,$4,$5,$6)`,
              [
                id(),
                COMPANY_ID,
                cid,
                owner || adminId,
                "CALL",
                "Discussed preferred location and budget.",
              ],
            );
          }
        }

        for (const name of [
          "Property introduction",
          "Visit reminder",
          "New inventory",
        ]) {
          await q(
            `insert into message_templates(
              id, company_id, name, category, language, body, status, created_by_id
            ) values($1,$2,$3,$4,$5,$6,$7,$8)`,
            [
              id(),
              COMPANY_ID,
              name,
              toDbCategory("Marketing"),
              "English",
              "Hello {{name}}, we have an update about your property enquiry.",
              "Demo approved",
              adminId,
            ],
          );
        }

        for (let i = 0; i < 5; i++) {
          await q(
            `insert into campaigns(
              id, company_id, created_by_id, name, status
            ) values($1,$2,$3,$4,$5)`,
            [
              id(),
              COMPANY_ID,
              adminId,
              `${locations[i]} property update`,
              "DRAFT",
            ],
          );
        }
      });
    })().catch((e) => {
      seedPromise = null;
      throw e;
    });
  }
  return seedPromise;
}
