import express from "express";
import { createHmac, timingSafeEqual } from "node:crypto";
import { query, tx, seed, hash, id, stages, findLogin } from "./db.mjs";
import { storePrivateFile, signPrivateFile } from "./storage.mjs";
import { whatsappAdapter, aiAdapter } from "./adapters.mjs";
import {
  parseCsvList,
  toDbAvailability,
  toDbCampaignStatus,
  toDbCategory,
  toDbFollowUpStatus,
  toDbIntent,
  toDbPossession,
  toDbPriority,
  toDbStage,
  toDbType,
  toDbVisitStatus,
  toUiActivity,
  toUiAudit,
  toUiCampaign,
  toUiCustomer,
  toUiFollowUp,
  toUiImport,
  toUiMessage,
  toUiProperty,
  toUiSettings,
  toUiStaff,
  toUiTemplate,
  toUiUser,
  toUiVisit,
} from "./mappers.mjs";
import { z } from "zod";

if (!process.env.VERCEL) await seed();

const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(express.json({ limit: "2mb" }));

const fail = (s, m) => {
  throw Object.assign(Error(m), { status: s });
};
const clean = (v) =>
  String(v ?? "")
    .trim()
    .slice(0, 4000);
const isUuid = (v) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    String(v || ""),
  );

const sessionSecret = () =>
  process.env.SESSION_SECRET ||
  process.env.DEMO_PASSWORD ||
  "subhak-session-secret";

const signToken = (uid, exp) => {
  const payload = `${uid}.${exp}`;
  const sig = createHmac("sha256", sessionSecret())
    .update(payload)
    .digest("hex");
  return `${payload}.${sig}`;
};

const verifySignedToken = (raw) => {
  const parts = String(raw || "").split(".");
  if (parts.length !== 3) return null;
  const [uid, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!isUuid(uid) || !Number.isFinite(exp) || exp <= Date.now()) return null;
  const expected = createHmac("sha256", sessionSecret())
    .update(`${uid}.${expStr}`)
    .digest("hex");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b) ? uid : null;
};

const loginAttempts = new Map();

app.use("/api", async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  try {
    await seed();
  } catch (e) {
    return res
      .status(500)
      .json({ error: e.message || "Database setup failed." });
  }
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "")
    .split(",")[0]
    .trim();
  if (
    req.method === "POST" &&
    req.headers.origin &&
    host &&
    new URL(req.headers.origin).host !== host
  )
    return res.sendStatus(403);

  const rawToken =
    req.headers.cookie?.match(/(?:^|; )sid=([a-zA-Z0-9._-]+)/)?.[1] || "";
  const uid = verifySignedToken(rawToken);
  if (uid) {
    const row = (
      await query(
        "select id, company_id, name, email, role, active from users where id=$1 and active",
        [uid],
      )
    )[0];
    if (row) req.user = toUiUser(row);
  }
  next();
});

app.post("/api/login", async (req, res) => {
  const key = req.ip;
  const attempts = loginAttempts.get(key) || [];
  const recent = attempts.filter((t) => t > Date.now() - 600000);
  if (recent.length >= 15) fail(429, "Too many attempts. Try again later.");
  const u = await findLogin(clean(req.body.email).toLowerCase());
  if (!u) {
    loginAttempts.set(key, [...recent, Date.now()]);
    fail(401, "Check your work email.");
  }
  await query("update users set last_login_at=now() where id=$1", [u.id]);
  const token = signToken(u.id, Date.now() + 28800000);
  const isHttps =
    req.secure ||
    String(req.headers["x-forwarded-proto"] || "")
      .split(",")[0]
      .trim() === "https";
  res.cookie("sid", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 28800000,
  });
  res.json({ ok: true });
});

app.use("/api", (req, res, next) =>
  req.user ? next() : res.status(401).json({ error: "Sign in to continue." }),
);

app.post("/api/logout", async (req, res) => {
  res.clearCookie("sid", { path: "/" });
  res.json({ ok: true });
});

const visibleCustomers = async (q, u) =>
  q(
    "select * from customers where company_id=$1 and not archived and ($2 or owner_id=$3) order by created_at desc",
    [u.company, u.role === "Admin", u.id],
  );

app.get("/api/workspace", async (req, res) => {
  const u = req.user;
  const admin = u.role === "Admin";
  const [
    customers,
    staffRows,
    companyRows,
    propRows,
    mediaRows,
    followRows,
    visitRows,
    msgRows,
    actRows,
    tplRows,
    campRows,
    campRecRows,
    importRows,
    auditRows,
  ] = await Promise.all([
    visibleCustomers(query, u),
    query(
      "select id, name, email, role, active from users where company_id=$1 and ($2 or id=$3) order by name",
      [u.company, admin, u.id],
    ),
    query("select * from companies where id=$1", [u.company]),
    query("select * from properties where company_id=$1 order by created_at desc", [
      u.company,
    ]),
    query(
      "select * from property_media where company_id=$1 order by sort_order asc, created_at asc",
      [u.company],
    ),
    query(
      `select f.* from follow_ups f join customers c on c.id=f.customer_id
       where f.company_id=$1 and not c.archived and ($2 or c.owner_id=$3)
       order by f.created_at desc`,
      [u.company, admin, u.id],
    ),
    query(
      `select v.* from site_visits v join customers c on c.id=v.customer_id
       where v.company_id=$1 and not c.archived and ($2 or c.owner_id=$3)
       order by v.created_at desc`,
      [u.company, admin, u.id],
    ),
    query(
      `select m.* from demo_messages m join customers c on c.id=m.customer_id
       where m.company_id=$1 and not c.archived and ($2 or c.owner_id=$3)
       order by m.created_at desc`,
      [u.company, admin, u.id],
    ),
    query(
      `select a.* from customer_activities a join customers c on c.id=a.customer_id
       where a.company_id=$1 and not c.archived and ($2 or c.owner_id=$3)
       order by a.created_at desc`,
      [u.company, admin, u.id],
    ),
    query(
      "select * from message_templates where company_id=$1 order by created_at desc",
      [u.company],
    ),
    query(
      "select * from campaigns where company_id=$1 and ($2 or created_by_id=$3) order by created_at desc",
      [u.company, admin, u.id],
    ),
    query(
      "select campaign_id, customer_id, status from campaign_recipients where company_id=$1",
      [u.company],
    ),
    query(
      "select * from customer_imports where company_id=$1 order by created_at desc",
      [u.company],
    ),
    admin
      ? query(
          "select * from audit_logs where company_id=$1 order by created_at desc",
          [u.company],
        )
      : Promise.resolve([]),
  ]);

  const mediaByProp = new Map();
  for (const m of mediaRows) {
    const arr = mediaByProp.get(m.property_id) || [];
    arr.push(m);
    mediaByProp.set(m.property_id, arr);
  }

  const visibleCustomerIds = new Set(customers.map((c) => c.id));
  const recByCamp = new Map();
  for (const cr of campRecRows) {
    if (cr.status === "EXCLUDED") continue;
    if (!admin && !visibleCustomerIds.has(cr.customer_id)) continue;
    const arr = recByCamp.get(cr.campaign_id) || [];
    arr.push(cr.customer_id);
    recByCamp.set(cr.campaign_id, arr);
  }

  const records = [
    ...propRows.map((r) => toUiProperty(r, mediaByProp.get(r.id) || [])),
    ...followRows.map(toUiFollowUp),
    ...visitRows.map(toUiVisit),
    ...msgRows.map(toUiMessage),
    ...actRows.map(toUiActivity),
    ...tplRows.map(toUiTemplate),
    ...campRows.map((r) => toUiCampaign(r, recByCamp.get(r.id) || [])),
    ...importRows.map(toUiImport),
    ...auditRows.map(toUiAudit),
  ].sort((a, b) => Date.parse(b.created || 0) - Date.parse(a.created || 0));

  res.json({
    user: u,
    customers: customers.map(toUiCustomer),
    records,
    staff: staffRows.map(toUiStaff),
    settings: toUiSettings(companyRows[0]),
  });
});

app.get("/api/attachment/:id", async (req, res) => {
  const u = req.user;
  if (!isUuid(req.params.id))
    return res.status(404).json({ error: "Attachment unavailable." });
  const rows = await query(
    `select m.attachment, c.owner_id from demo_messages m
     join customers c on c.id=m.customer_id
     where m.id=$1 and m.company_id=$2 and not c.archived`,
    [req.params.id, u.company],
  );
  const row = rows[0];
  if (
    !row ||
    (u.role !== "Admin" && row.owner_id !== u.id) ||
    !row.attachment
  )
    return res.status(404).json({ error: "Attachment unavailable." });
  const target = await signPrivateFile(row.attachment);
  if (!target)
    return res.status(404).json({ error: "Attachment unavailable." });
  if (target.startsWith("data:")) {
    const base64 = target.slice(target.indexOf(",") + 1);
    res.set("Content-Type", row.attachment.type);
    res.set(
      "Content-Disposition",
      `attachment; filename="${String(row.attachment.name || "file").replace(/"/g, "")}"`,
    );
    return res.send(Buffer.from(base64, "base64"));
  }
  return res.redirect(302, target);
});

app.post("/api/action", async (req, res) => {
  const u = req.user;
  const A = u.role === "Admin";
  const b = req.body;
  const p = b.values || {};
  const action = clean(b.action);
  const admin = () => {
    if (!A) fail(403, "Administrator access required.");
  };

  await tx(async (q) => {
    const companyRow = (
      await q("select * from companies where id=$1 for update", [u.company])
    )[0];
    const settings = toUiSettings(companyRow);
    const customerRows = await visibleCustomers(q, u);
    const c =
      b.customer && isUuid(b.customer)
        ? customerRows.find((x) => x.id === b.customer)
        : null;
    const need = () => {
      if (!c) fail(404, "Customer unavailable.");
    };
    const required = (k) => {
      if (!clean(p[k])) fail(400, "Enter " + k + ".");
      return clean(p[k]);
    };
    const auditLog = (act, entityType = null, entityId = null, details = {}) =>
      q(
        `insert into audit_logs(id, company_id, actor_id, action, entity_type, entity_id, details)
         values($1,$2,$3,$4,$5,$6,$7::jsonb)`,
        [id(), u.company, u.id, act, entityType, entityId, JSON.stringify(details)],
      );
    const custActivity = (
      customerId,
      type,
      summary,
      oldVal = null,
      newVal = null,
      details = {},
    ) =>
      q(
        `insert into customer_activities(id, company_id, customer_id, author_id, type, summary, old_value, new_value, details)
         values($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)`,
        [
          id(),
          u.company,
          customerId,
          u.id,
          type,
          summary,
          oldVal,
          newVal,
          JSON.stringify(details),
        ],
      );

    if (action === "bulkArchive") {
      admin();
      const ids = z.array(z.string()).min(1).max(1000).parse(p.ids);
      if (ids.some((cid) => !isUuid(cid) || !customerRows.some((x) => x.id === cid)))
        fail(404, "Customer selection changed.");
      for (const cid of ids) {
        await q(
          "update customers set archived=true where id=$1 and company_id=$2",
          [cid, u.company],
        );
        await custActivity(cid, "SYSTEM", "Customer archived");
      }
    } else if (action === "import") {
      admin();
      const incoming = z
        .array(
          z.object({
            name: z.string().trim().min(1).max(160),
            phone: z.string(),
            location: z.string().max(160),
          }),
        )
        .min(1)
        .max(1000)
        .parse(p.rows);
      const importId = id();
      const fileName = clean(p.fileName) || "Customer import";
      await q(
        `insert into customer_imports(id, company_id, uploaded_by_id, file_name, total_rows, status)
         values($1,$2,$3,$4,$5,'COMPLETED')`,
        [importId, u.company, u.id, fileName, incoming.length],
      );
      let added = 0;
      for (const [i, row] of incoming.entries()) {
        const phone = row.phone
          .replace(/[^0-9]/g, "")
          .replace(/^91(?=\d{10}$)/, "");
        if (!/^\d{10}$/.test(phone))
          fail(400, "Invalid phone on row " + (i + 2) + ". No rows imported.");
        const inserted = await q(
          `insert into customers(
            id, company_id, import_id, full_name, phone, preferred_location,
            stage, priority, priority_score, lead_source, consent_status
          ) values($1,$2,$3,$4,$5,$6,'NEW','WARM',20,'Import','UNKNOWN')
          on conflict(company_id, phone) do nothing returning id`,
          [id(), u.company, importId, row.name, phone, row.location],
        );
        added += inserted.length;
      }
      const skipped = incoming.length - added;
      await q(
        "update customer_imports set inserted_count=$1, duplicate_count=$2 where id=$3",
        [added, skipped, importId],
      );
      await auditLog(
        `Imported ${added} customers · ${skipped} duplicates skipped`,
        "IMPORT",
        importId,
        { by: u.name },
      );
    } else if (action === "customer") {
      if (b.customer) need();
      else admin();
      const cur = c ? toUiCustomer(c) : {
        name: "",
        location: "",
        priority: "Normal",
        type: "Apartment",
        intent: "Buy",
        amenities: "",
        possession: "Ready",
        source: "Website",
        stage: "New",
        lossReason: "",
        bhk: 0,
        budget: 0,
        consent: false,
      };
      const d = { ...cur };
      for (const k of [
        "name",
        "location",
        "priority",
        "type",
        "intent",
        "amenities",
        "possession",
        "source",
        "stage",
        "lossReason",
      ])
        if (k in p) d[k] = clean(p[k]);
      for (const k of ["bhk", "budget"])
        if (k in p) d[k] = z.coerce.number().int().nonnegative().parse(p[k]);
      if ("consent" in p) d.consent = p.consent === true;

      const phone = clean(p.phone ?? c?.phone)
        .replace(/[^0-9]/g, "")
        .replace(/^91(?=\d{10}$)/, "");
      if (!d.name || !/^\d{10}$/.test(phone) || !stages.includes(d.stage))
        fail(400, "Enter a name, a ten-digit phone and a valid stage.");
      if (d.stage === "Lost" && !d.lossReason)
        fail(400, "Choose a loss reason.");

      let owner = c?.owner_id || null;
      if ("owner" in p) {
        admin();
        owner = p.owner || null;
        if (
          owner &&
          (!isUuid(owner) ||
            !(
              await q(
                "select id from users where company_id=$1 and id=$2 and active and role='EMPLOYEE'",
                [u.company, owner],
              )
            ).length)
        )
          fail(400, "Choose an active employee.");
      }

      const { priority, priority_score } = toDbPriority(d.priority);
      const dbStage = toDbStage(d.stage);
      const lossReason = dbStage === "LOST" ? d.lossReason : null;
      const consentStatus = d.consent
        ? "OPTED_IN"
        : c?.consent_status === "OPTED_IN"
          ? "OPTED_OUT"
          : c?.consent_status || "UNKNOWN";
      const optedOutAt =
        consentStatus === "OPTED_OUT"
          ? c?.opted_out_at || new Date().toISOString()
          : null;
      const consentRecordedAt = d.consent
        ? c?.consent_recorded_at || new Date().toISOString()
        : c?.consent_recorded_at || null;

      const cid = c?.id || id();
      if (c) {
        await q(
          `update customers set
            owner_id=$1, full_name=$2, phone=$3, budget=$4,
            preferred_location=$5, bhk=$6, property_type=$7,
            possession_pref=$8, intent=$9, amenities=$10,
            lead_source=$11, stage=$12, priority=$13, priority_score=$14,
            loss_reason=$15, consent_status=$16, consent_recorded_at=$17,
            opted_out_at=$18, last_interaction_at=now()
          where id=$19 and company_id=$20`,
          [
            owner,
            d.name,
            phone,
            d.budget,
            d.location,
            d.bhk,
            toDbType(d.type),
            toDbPossession(d.possession),
            toDbIntent(d.intent),
            parseCsvList(d.amenities),
            d.source || "Other",
            dbStage,
            priority,
            priority_score,
            lossReason,
            consentStatus,
            consentRecordedAt,
            optedOutAt,
            cid,
            u.company,
          ],
        );
      } else {
        await q(
          `insert into customers(
            id, company_id, owner_id, full_name, phone, budget,
            preferred_location, bhk, property_type, possession_pref, intent,
            amenities, lead_source, stage, priority, priority_score,
            loss_reason, consent_status, consent_recorded_at, opted_out_at
          ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
          [
            cid,
            u.company,
            owner,
            d.name,
            phone,
            d.budget,
            d.location,
            d.bhk,
            toDbType(d.type),
            toDbPossession(d.possession),
            toDbIntent(d.intent),
            parseCsvList(d.amenities),
            d.source || "Other",
            dbStage,
            priority,
            priority_score,
            lossReason,
            consentStatus,
            consentRecordedAt,
            optedOutAt,
          ],
        );
      }

      if ((!c && owner) || (c && c.owner_id !== owner)) {
        await q(
          `insert into lead_assignments(
            id, company_id, customer_id, from_user_id, to_user_id, assigned_by_id, method
          ) values($1,$2,$3,$4,$5,$6,'MANUAL')`,
          [id(), u.company, cid, c?.owner_id || null, owner, u.id],
        );
      }

      const ownerName = owner
        ? (await q("select name from users where id=$1", [owner]))[0]?.name ||
          owner
        : "unassigned";
      const summary = !c
        ? "Enquiry created"
        : c.owner_id !== owner
          ? "Lead reassigned to " + ownerName
          : cur.stage !== d.stage
            ? "Stage changed to " + d.stage
            : "Customer updated";
      const actType =
        c && cur.stage !== d.stage ? "STAGE_CHANGE" : "SYSTEM";
      await custActivity(
        cid,
        actType,
        summary,
        c ? cur.stage : null,
        d.stage,
      );
    } else if (action === "archive") {
      admin();
      need();
      await q("update customers set archived=true where id=$1 and company_id=$2", [
        c.id,
        u.company,
      ]);
      await custActivity(c.id, "SYSTEM", "Customer archived");
    } else if (action === "handover") {
      need();
      await q(
        "update customers set human_handling=$1, last_interaction_at=now() where id=$2 and company_id=$3",
        [!!p.human, c.id, u.company],
      );
      await custActivity(
        c.id,
        "SYSTEM",
        p.human ? "Human handling enabled" : "Assistant handling resumed",
      );
    } else if (["Note", "Call"].includes(action)) {
      need();
      const summary = required("name");
      const dbType = action === "Call" ? "CALL" : "NOTE";
      if (b.id) {
        if (!isUuid(b.id)) fail(404, "Activity unavailable.");
        const existing = (
          await q(
            "select * from customer_activities where id=$1 and company_id=$2 and customer_id=$3 and type=$4",
            [b.id, u.company, c.id, dbType],
          )
        )[0];
        if (!existing) fail(404, "Activity unavailable.");
        await q("update customer_activities set summary=$1 where id=$2", [
          summary,
          b.id,
        ]);
        await custActivity(c.id, "SYSTEM", `${action} updated · ${summary}`);
      } else {
        await custActivity(c.id, dbType, summary);
      }
      await q(
        "update customers set first_response_at=coalesce(first_response_at, now()), last_interaction_at=now() where id=$1",
        [c.id],
      );
    } else if (action === "Message") {
      need();
      const body = required("name");
      let storedAttachment = null;
      if (p.attachment) {
        const allowed = ["application/pdf", "image/png", "image/jpeg"];
        const a = p.attachment;
        if (
          !allowed.includes(a.type) ||
          typeof a.data !== "string" ||
          a.data.length > 1400000 ||
          !a.data.startsWith("data:" + a.type + ";base64,") ||
          !a.name
        )
          fail(400, "Choose a JPG, PNG or PDF under 1 MB.");
        storedAttachment = await storePrivateFile({
          company: u.company,
          folder: "inbox/" + c.id,
          name: clean(a.name),
          type: a.type,
          dataUrl: a.data,
        });
      }
      const msgPayload = await whatsappAdapter.sendMessage({
        text: body,
        attachment: storedAttachment,
      });
      await q(
        `insert into demo_messages(id, company_id, customer_id, author_id, direction, body, attachment)
         values($1,$2,$3,$4,$5,$6,$7::jsonb)`,
        [
          id(),
          u.company,
          c.id,
          u.id,
          msgPayload.direction === "Inbound" ? "INBOUND" : "OUTBOUND",
          body,
          msgPayload.attachment ? JSON.stringify(msgPayload.attachment) : null,
        ],
      );
      await q(
        "update customers set first_response_at=coalesce(first_response_at, now()), last_interaction_at=now() where id=$1",
        [c.id],
      );
    } else if (action === "Follow-up") {
      need();
      const title = required("name");
      const due = new Date(required("due")).toISOString();
      const statusLabel = clean(p.status) || "Open";
      if (!["Open", "Completed"].includes(statusLabel))
        fail(400, "Invalid follow-up status");
      const dbStatus = toDbFollowUpStatus(statusLabel);
      const completedAt =
        dbStatus === "COMPLETED" ? new Date().toISOString() : null;
      if (b.id) {
        if (!isUuid(b.id)) fail(404, "Activity unavailable.");
        const existing = (
          await q(
            "select * from follow_ups where id=$1 and company_id=$2 and customer_id=$3",
            [b.id, u.company, c.id],
          )
        )[0];
        if (!existing) fail(404, "Activity unavailable.");
        await q(
          "update follow_ups set title=$1, due_at=$2, status=$3, completed_at=$4 where id=$5",
          [title, due, dbStatus, completedAt, b.id],
        );
        await custActivity(
          c.id,
          "SYSTEM",
          `Follow-up updated · ${statusLabel}`,
        );
      } else {
        await q(
          `insert into follow_ups(id, company_id, customer_id, assigned_to_id, created_by_id, title, due_at, status, completed_at)
           values($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            id(),
            u.company,
            c.id,
            c.owner_id || u.id,
            u.id,
            title,
            due,
            dbStatus,
            completedAt,
          ],
        );
      }
    } else if (action === "Visit") {
      need();
      const notes = required("name");
      const scheduledAt = new Date(required("due")).toISOString();
      const statusLabel = clean(p.status) || "Scheduled";
      if (!["Scheduled", "Completed", "Cancelled"].includes(statusLabel))
        fail(400, "Invalid visit status");
      const dbStatus = toDbVisitStatus(statusLabel);
      const propertyId = required("property");
      if (
        !isUuid(propertyId) ||
        !(
          await q("select id from properties where company_id=$1 and id=$2", [
            u.company,
            propertyId,
          ])
        ).length
      )
        fail(400, "Invalid property");

      const existing =
        b.id && isUuid(b.id)
          ? (
              await q(
                "select * from site_visits where id=$1 and company_id=$2 and customer_id=$3",
                [b.id, u.company, c.id],
              )
            )[0]
          : null;
      if (b.id && !existing) fail(404, "Activity unavailable.");

      const assigneeId = existing?.assigned_to_id ?? c.owner_id ?? u.id;
      if (dbStatus === "SCHEDULED") {
        const conflict = await q(
          `select id from site_visits
           where company_id=$1 and assigned_to_id is not distinct from $2
             and status='SCHEDULED' and scheduled_at=$3 and id<>$4`,
          [
            u.company,
            assigneeId,
            scheduledAt,
            existing?.id || "00000000-0000-0000-0000-000000000000",
          ],
        );
        if (conflict.length)
          fail(409, "This employee already has a visit at that time.");
      }

      if (existing) {
        await q(
          `update site_visits set property_id=$1, scheduled_at=$2, status=$3, notes=$4
           where id=$5`,
          [propertyId, scheduledAt, dbStatus, notes, existing.id],
        );
        if (dbStatus === "COMPLETED" && existing.status !== "COMPLETED") {
          await q(
            `insert into follow_ups(id, company_id, customer_id, assigned_to_id, created_by_id, source_visit_id, kind, title, due_at, status)
             values($1,$2,$3,$4,$5,$6,'POST_VISIT','Follow up after property visit',$7,'OPEN')`,
            [
              id(),
              u.company,
              c.id,
              c.owner_id || u.id,
              u.id,
              existing.id,
              new Date(Date.now() + 86400000).toISOString(),
            ],
          );
        }
        await custActivity(c.id, "SYSTEM", `Visit updated · ${statusLabel}`);
      } else {
        const visitId = id();
        await q(
          `insert into site_visits(id, company_id, customer_id, property_id, assigned_to_id, created_by_id, scheduled_at, status, notes)
           values($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            visitId,
            u.company,
            c.id,
            propertyId,
            assigneeId,
            u.id,
            scheduledAt,
            dbStatus,
            notes,
          ],
        );
        if (dbStatus === "COMPLETED") {
          await q(
            `insert into follow_ups(id, company_id, customer_id, assigned_to_id, created_by_id, source_visit_id, kind, title, due_at, status)
             values($1,$2,$3,$4,$5,$6,'POST_VISIT','Follow up after property visit',$7,'OPEN')`,
            [
              id(),
              u.company,
              c.id,
              c.owner_id || u.id,
              u.id,
              visitId,
              new Date(Date.now() + 86400000).toISOString(),
            ],
          );
        }
      }
    } else if (action === "Property") {
      admin();
      const name = required("name");
      const location = clean(p.location);
      const price = z.coerce.number().int().positive().parse(p.price);
      const bhk = z.coerce.number().int().positive().parse(p.bhk);
      const propertyType = toDbType(clean(p.type));
      const possession = toDbPossession(clean(p.possession));
      const availability = toDbAvailability(clean(p.availability));
      const amenities = parseCsvList(p.amenities);
      const description = clean(p.description);
      if (b.id) {
        if (!isUuid(b.id)) fail(404, "Record unavailable.");
        const existing = (
          await q("select id from properties where id=$1 and company_id=$2", [
            b.id,
            u.company,
          ])
        )[0];
        if (!existing) fail(404, "Record unavailable.");
        await q(
          `update properties set name=$1, location=$2, price=$3, bhk=$4,
           property_type=$5, possession=$6, availability=$7, amenities=$8, description=$9
           where id=$10`,
          [
            name,
            location,
            price,
            bhk,
            propertyType,
            possession,
            availability,
            amenities,
            description,
            b.id,
          ],
        );
        await auditLog("Property saved", "PROPERTY", b.id);
      } else {
        const pid = id();
        const code = "PROP-" + pid.slice(0, 8).toUpperCase();
        await q(
          `insert into properties(id, company_id, code, name, location, price, bhk, property_type, possession, availability, amenities, description, created_by_id)
           values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [
            pid,
            u.company,
            code,
            name,
            location,
            price,
            bhk,
            propertyType,
            possession,
            availability,
            amenities,
            description,
            u.id,
          ],
        );
        await auditLog("Property saved", "PROPERTY", pid);
      }
    } else if (action === "Template") {
      admin();
      const name = required("name");
      const body = required("body");
      const header = clean(p.header);
      const footer = clean(p.footer);
      const language = required("language");
      const category = toDbCategory(required("category"));
      if (b.id) {
        if (!isUuid(b.id)) fail(404, "Record unavailable.");
        const existing = (
          await q(
            "select id from message_templates where id=$1 and company_id=$2",
            [b.id, u.company],
          )
        )[0];
        if (!existing) fail(404, "Record unavailable.");
        await q(
          `update message_templates set name=$1, body=$2, header=$3, footer=$4, language=$5, category=$6
           where id=$7`,
          [name, body, header, footer, language, category, b.id],
        );
        await auditLog("Template saved", "TEMPLATE", b.id);
      } else {
        const tid = id();
        await q(
          `insert into message_templates(id, company_id, name, category, language, header, body, footer, status, created_by_id)
           values($1,$2,$3,$4,$5,$6,$7,$8,'Demo approved',$9)`,
          [tid, u.company, name, category, language, header, body, footer, u.id],
        );
        await auditLog("Template saved", "TEMPLATE", tid);
      }
    } else if (action === "Campaign") {
      if (!A && !settings.employeeDrafts)
        fail(403, "Employee drafts are disabled.");
      const name = required("name");
      const templateId =
        p.template && isUuid(p.template) ? clean(p.template) : null;
      const ids = z.array(z.string()).parse(p.recipients || []);
      const validIds = ids.filter(isUuid);
      const eligibleIds = customerRows
        .filter((x) => validIds.includes(x.id) && x.consent_status === "OPTED_IN")
        .map((x) => x.id);
      const excludedCount = new Set(ids).size - eligibleIds.length;

      let campId = b.id;
      if (campId) {
        if (!isUuid(campId)) fail(404, "Record unavailable.");
        const existing = (
          await q(
            "select * from campaigns where id=$1 and company_id=$2 and ($3 or created_by_id=$4)",
            [campId, u.company, A, u.id],
          )
        )[0];
        if (!existing) fail(404, "Record unavailable.");
        if (existing.status !== "DRAFT")
          fail(409, "Only drafts can be edited.");
        await q(
          `update campaigns set name=$1, template_id=$2, eligible_count=$3, excluded_count=$4
           where id=$5`,
          [name, templateId, eligibleIds.length, excludedCount, campId],
        );
        await q("delete from campaign_recipients where campaign_id=$1", [
          campId,
        ]);
      } else {
        campId = id();
        await q(
          `insert into campaigns(id, company_id, created_by_id, template_id, name, status, eligible_count, excluded_count)
           values($1,$2,$3,$4,$5,'DRAFT',$6,$7)`,
          [
            campId,
            u.company,
            u.id,
            templateId,
            name,
            eligibleIds.length,
            excludedCount,
          ],
        );
      }
      for (const cid of eligibleIds) {
        await q(
          `insert into campaign_recipients(id, company_id, campaign_id, customer_id, status)
           values($1,$2,$3,$4,'ELIGIBLE')`,
          [id(), u.company, campId, cid],
        );
      }
      await auditLog("Campaign saved", "CAMPAIGN", campId);
    } else if (action === "syncTemplates") {
      admin();
      const syncResult = await whatsappAdapter.syncTemplates({ settings });
      await q("update companies set whatsapp_last_sync=$1 where id=$2", [
        syncResult.syncedAt,
        u.company,
      ]);
      await auditLog("Template library synchronized locally", "COMPANY", u.company);
    } else if (action === "previewAI") {
      admin();
      need();
      const replyPreview = await aiAdapter.generateReplyPreview({
        settings,
        customer: toUiCustomer(c),
      });
      await custActivity(c.id, "AI_PREVIEW", replyPreview.text);
    } else if (action === "profile") {
      const name = required("name");
      const newPw = clean(p.newPassword);
      if (newPw) {
        const curPw = clean(p.currentPassword);
        const existing = (
          await q("select password_hash from users where id=$1 and company_id=$2", [
            u.id,
            u.company,
          ])
        )[0];
        if (
          !curPw ||
          !existing ||
          !timingSafeEqual(
            Buffer.from(hash(curPw, existing.password_hash.split(":")[0])),
            Buffer.from(existing.password_hash),
          )
        )
          fail(401, "Current password is incorrect.");
        const validPw = z.string().min(10).parse(newPw);
        await q(
          "update users set name=$1, password_hash=$2 where id=$3 and company_id=$4",
          [name, hash(validPw), u.id, u.company],
        );
      } else {
        await q("update users set name=$1 where id=$2 and company_id=$3", [
          name,
          u.id,
          u.company,
        ]);
      }
      await auditLog("Profile updated", "USER", u.id);
    } else if (action === "retireProperty") {
      admin();
      if (!b.id || !isUuid(b.id)) fail(404, "Property unavailable");
      const prop = (
        await q("select id, name from properties where id=$1 and company_id=$2", [
          b.id,
          u.company,
        ])
      )[0];
      if (!prop) fail(404, "Property unavailable");
      await q("update properties set availability='ARCHIVED' where id=$1", [
        prop.id,
      ]);
      await auditLog("Archived property " + prop.name, "PROPERTY", prop.id);
    } else if (action === "campaignStatus") {
      admin();
      if (!b.id || !isUuid(b.id)) fail(404, "Campaign unavailable");
      const camp = (
        await q("select * from campaigns where id=$1 and company_id=$2", [
          b.id,
          u.company,
        ])
      )[0];
      if (!camp) fail(404, "Campaign unavailable");
      const state = clean(p.status);
      const transitions = {
        DRAFT: ["Approved", "Cancelled"],
        APPROVED: ["Scheduled", "Simulated delivery", "Paused", "Cancelled"],
        SCHEDULED: ["Simulated delivery", "Paused", "Cancelled"],
        PAUSED: ["Approved", "Cancelled"],
      };
      if (!transitions[camp.status]?.includes(state))
        fail(400, "Invalid campaign transition.");

      const recRows = await q(
        "select customer_id from campaign_recipients where campaign_id=$1 and status<>'EXCLUDED'",
        [camp.id],
      );
      const recIds = recRows.map((x) => x.customer_id);

      if (
        state === "Approved" &&
        (!recIds.length ||
          !camp.template_id ||
          !(
            await q(
              "select id from message_templates where id=$1 and company_id=$2",
              [camp.template_id, u.company],
            )
          ).length)
      )
        fail(
          400,
          "Select a template and at least one consenting recipient before approval.",
        );

      let scheduledAt = camp.scheduled_at;
      if (state === "Scheduled") {
        const t = Date.parse(p.due);
        if (!Number.isFinite(t) || t <= Date.now())
          fail(400, "Choose a future delivery time.");
        scheduledAt = new Date(t).toISOString();
      }
      if (
        state === "Simulated delivery" &&
        camp.status === "SCHEDULED" &&
        Date.parse(camp.scheduled_at) > Date.now()
      )
        fail(409, "The scheduled delivery time has not arrived.");

      const dbStatus = toDbCampaignStatus(state);
      if (state === "Simulated delivery") {
        const author = (
          await q("select role from users where id=$1", [camp.created_by_id])
        )[0];
        const eligible = customerRows.filter(
          (cx) =>
            recIds.includes(cx.id) &&
            cx.consent_status === "OPTED_IN" &&
            (author?.role === "ADMIN" || cx.owner_id === camp.created_by_id),
        );
        if (!eligible.length) fail(400, "No eligible recipients.");
        const today = new Date().toLocaleDateString("en-CA", {
          timeZone: "Asia/Kolkata",
        });
        const usage = await q(
          "select coalesce(sum(delivered_count),0) as n from daily_message_usage where company_id=$1 and usage_date=$2::date",
          [u.company, today],
        );
        if (Number(usage[0].n) + eligible.length > settings.cap)
          fail(409, "Daily campaign cap reached.");

        const delivery = await whatsappAdapter.deliverCampaign({
          campaign: toUiCampaign(camp, recIds),
          eligibleCustomers: eligible.map(toUiCustomer),
        });
        await q(
          `update campaigns set status=$1, sent_count=$2, delivered_count=$3, excluded_count=$4, completed_at=now()
           where id=$5`,
          [
            dbStatus,
            delivery.delivered,
            delivery.delivered,
            delivery.excluded,
            camp.id,
          ],
        );
        await q(
          `update campaign_recipients set status='DELIVERED'
           where campaign_id=$1 and customer_id = any($2::uuid[])`,
          [camp.id, delivery.recipients],
        );
        await q(
          `insert into daily_message_usage(id, company_id, usage_date, category, sent_count, delivered_count, estimated_cost_inr)
           values($1,$2,$3::date,'MARKETING',$4,$4,$5)
           on conflict(company_id, usage_date, category) do update
           set sent_count = daily_message_usage.sent_count + excluded.sent_count,
               delivered_count = daily_message_usage.delivered_count + excluded.delivered_count,
               estimated_cost_inr = daily_message_usage.estimated_cost_inr + excluded.estimated_cost_inr`,
          [
            id(),
            u.company,
            today,
            delivery.delivered,
            Number((delivery.delivered * 0.88).toFixed(2)),
          ],
        );
      } else {
        await q(
          `update campaigns set status=$1, scheduled_at=$2, approved_by_id=coalesce(approved_by_id, $3)
           where id=$4`,
          [
            dbStatus,
            scheduledAt,
            state === "Approved" ? u.id : null,
            camp.id,
          ],
        );
      }
      await auditLog(`${camp.name} · ${state}`, "CAMPAIGN", camp.id);
    } else if (action === "settings") {
      admin();
      const patch = z
        .object({
          name: z.string().trim().min(1),
          logo: z
            .string()
            .max(280000)
            .regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/),
          sources: z.string().max(1000),
          reminders: z.boolean(),
          address: z.string(),
          contact: z.string(),
          cap: z.coerce.number().int().positive(),
          warning: z.coerce.number().int().nonnegative(),
          sla: z.coerce.number().positive(),
          weights: z.array(z.coerce.number().min(0).max(100)).length(6),
          collect: z.string().max(500),
          escalation: z.string().max(500),
          greeting: z.string().min(1),
          ai: z.boolean(),
          connected: z.boolean(),
          employeeDrafts: z.boolean(),
        })
        .partial()
        .parse(p);
      Object.assign(settings, patch);
      if (
        settings.warning > settings.cap ||
        settings.weights.reduce((a, b) => a + b, 0) !== 100
      )
        fail(
          400,
          "Check the warning threshold and the matching weights (total 100).",
        );
      await q(
        `update companies set
          name=$1, logo_url=$2, lead_sources=$3, reminders_enabled=$4,
          address=$5, contact_email=$6, daily_campaign_cap=$7,
          daily_warning_threshold=$8, first_response_sla_min=$9,
          matching_weights=$10::jsonb, ai_collect_prefs=$11,
          ai_escalation_prefs=$12, ai_greeting=$13, ai_enabled=$14,
          whatsapp_connected=$15, employee_drafts_enabled=$16
        where id=$17`,
        [
          settings.name,
          settings.logo || null,
          parseCsvList(settings.sources),
          settings.reminders,
          settings.address || null,
          settings.contact || null,
          settings.cap,
          settings.warning,
          settings.sla,
          JSON.stringify(settings.weights),
          settings.collect || null,
          settings.escalation || null,
          settings.greeting,
          settings.ai,
          settings.connected,
          settings.employeeDrafts,
          u.company,
        ],
      );
      await auditLog("Workspace settings updated", "COMPANY", u.company);
    } else if (action === "employee") {
      admin();
      const name = required("name");
      const email = z.email().parse(p.email).toLowerCase();
      if (b.id) {
        if (
          !isUuid(b.id) ||
          !(
            await q(
              "select id from users where id=$1 and company_id=$2 and role='EMPLOYEE'",
              [b.id, u.company],
            )
          ).length
        )
          fail(404, "Employee unavailable");
        if (!p.active && customerRows.some((cx) => cx.owner_id === b.id))
          fail(409, "Reassign this employee’s leads first.");
        await q("update users set name=$1, email=$2, active=$3 where id=$4", [
          name,
          email,
          !!p.active,
          b.id,
        ]);
      } else {
        if (
          (
            await q(
              "select id from users where company_id=$1 and role='EMPLOYEE'",
              [u.company],
            )
          ).length >= 10
        )
          fail(409, "Employee limit reached");
        const pw = z.string().min(10).parse(p.password);
        const uid = id();
        await q(
          "insert into users(id, company_id, email, name, role, password_hash, active) values($1,$2,$3,$4,'EMPLOYEE',$5,true)",
          [uid, u.company, email, name, hash(pw)],
        );
        await q(
          "insert into user_permissions(user_id, company_id) values($1,$2)",
          [uid, u.company],
        );
      }
      await auditLog("Employee details saved", "USER", b.id || null);
    } else if (action === "export") {
      admin();
      await auditLog("Customer directory exported", "COMPANY", u.company);
    } else {
      fail(400, "Unknown action");
    }
  });
  res.json({ ok: true });
});

app.use("/api", (req, res) =>
  res.status(404).json({ error: "Unknown endpoint" }),
);

app.use((e, req, res, next) => {
  const status =
    e.status ||
    (e.code === "23505"
      ? 409
      : e instanceof z.ZodError || e instanceof RangeError
        ? 400
        : 500);
  if (status === 500) console.error(e);
  res.status(status).json({
    error:
      e.code === "23505"
        ? "This phone number or email is already in use."
        : status === 500
          ? "Unable to save. Try again."
          : e instanceof z.ZodError
            ? "Check the values entered."
            : e.message,
  });
});

if (!process.env.VERCEL) {
  if (
    process.env.NODE_ENV !== "production" &&
    process.env.SERVE_BUILD !== "1"
  ) {
    const { createServer } = await import("vite");
    const vite = await createServer({
      server: {
        middlewareMode: true,
        fs: {
          deny: [
            ".env",
            ".env.*",
            "**/.data/**",
            "**/server/**",
            "**/qa/**",
            "**/*.log",
            "**/.git/**",
          ],
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static("dist"));
    app.get("/{*path}", (req, res) =>
      res.sendFile("index.html", { root: "dist" }),
    );
  }
  app.listen(Number(process.env.PORT) || 4173, "127.0.0.1", () =>
    console.log(
      "Subhak CRM ready at http://127.0.0.1:" + (process.env.PORT || 4173),
    ),
  );
}

export default app;
