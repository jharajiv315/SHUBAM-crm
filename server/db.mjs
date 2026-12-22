import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { randomUUID, randomBytes, scryptSync } from "node:crypto";
export const id = randomUUID;
export const hash = (pw, s = randomBytes(16).toString("hex")) =>
  s + ":" + scryptSync(pw, s, 64).toString("hex");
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
export const record = async (q, company, author, kind, data, customer = null) =>
  q(
    "insert into records(id,company,author,kind,data,customer) values($1,$2,$3,$4,$5,$6) returning id",
    [id(), company, author, kind, JSON.stringify(data), customer],
  );
const day = (n) => new Date(Date.now() + n * 86400000).toISOString();
export function seed() {
  if (!seedPromise) {
    seedPromise = (async () => {
      await connect();
      if ((await query("select id from companies limit 1")).length) return;
      const password = process.env.DEMO_PASSWORD;
      if (!password) throw Error("Set DEMO_PASSWORD before first start");
      await tx(async (q) => {
    await q("insert into companies values($1,$2)", [
      "subhak",
      JSON.stringify(settings),
    ]);
    const staff = [
      "Ananya Rao",
      "Rohan Shah",
      "Meera Kulkarni",
      "Kabir Desai",
      "Isha Joshi",
      "Aman Mehta",
    ];
    for (const [i, name] of staff.entries())
      await q(
        "insert into users(id,company,email,name,role,hash) values($1,$2,$3,$4,$5,$6)",
        [
          "u" + i,
          "subhak",
          (i ? name.split(" ")[0].toLowerCase() : "admin") + "@subhak.example",
          name,
          i ? "Employee" : "Admin",
          hash(password),
        ],
      );
    const props = [];
    for (let i = 0; i < 20; i++) {
      const data = {
        name:
          ["Aster", "Westhaven", "Pinecrest", "Lakeview", "Saffron"][i % 5] +
          " " +
          ["Residences", "Court", "Terraces", "Heights"][Math.floor(i / 5)],
        location: locations[i % 8],
        price: 4500000 + i * 490000,
        bhk: 1 + (i % 4),
        type: "Apartment",
        availability: "Available",
        possession: i % 2 ? "Under construction" : "Ready",
        amenities: "Parking, Garden",
      };
      props.push((await record(q, "subhak", "u0", "Property", data))[0].id);
    }
    for (let i = 0; i < 60; i++) {
      const c = "c" + i,
        owner = i % 11 ? "u" + (1 + (i % 5)) : null;
      const d = {
        name:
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
          ],
        location: locations[i % 8],
        budget: 5000000 + (i % 18) * 500000,
        bhk: 1 + (i % 4),
        type: "Apartment",
        possession: "Ready",
        amenities: "Parking",
        priority: ["Normal", "Hot", "High"][i % 3],
        source: ["Website", "Referral", "Walk-in", "WhatsApp", "Employee"][
          i % 5
        ],
        stage: stages[i % 8],
        consent: i % 4 !== 0,
        intent: "Buy",
        lossReason: i % 8 === 6 ? "Budget issue" : "",
      };
      await q(
        "insert into customers(id,company,owner,phone,data,created) values($1,$2,$3,$4,$5,$6)",
        [
          c,
          "subhak",
          owner,
          "000000" + String(i).padStart(4, "0"),
          JSON.stringify(d),
          day(-Math.floor(i * 0.51)),
        ],
      );
      if (i < 25)
        await record(
          q,
          "subhak",
          owner || "u0",
          "Follow-up",
          {
            name: "Confirm property preferences",
            due: day((i % 10) - 3),
            status: "Open",
          },
          c,
        );
      if (i < 12)
        await record(
          q,
          "subhak",
          owner || "u0",
          "Visit",
          {
            name: "Property walkthrough",
            property: props[i],
            due: day(i % 6),
            status: "Scheduled",
          },
          c,
        );
      if (i < 10)
        await record(
          q,
          "subhak",
          owner || "u0",
          "Message",
          {
            name: "Could you share available homes in " + d.location + "?",
            direction: "Inbound",
          },
          c,
        );
      if (i % 3 === 1)
        await record(
          q,
          "subhak",
          owner || "u0",
          "Call",
          { name: "Discussed preferred location and budget." },
          c,
        );
    }
    for (const name of [
      "Property introduction",
      "Visit reminder",
      "New inventory",
    ])
      await record(q, "subhak", "u0", "Template", {
        name,
        body: "Hello {{name}}, we have an update about your property enquiry.",
        status: "Demo approved",
        category: "Marketing",
        language: "English",
      });
    for (let i = 0; i < 5; i++)
      await record(q, "subhak", "u0", "Campaign", {
        name: locations[i] + " property update",
        status: "Draft",
        recipients: [],
      });
  });
    })().catch((e) => {
      seedPromise = null;
      throw e;
    });
  }
  return seedPromise;
}
