import express from "express";
import {
  randomBytes,
  createHash,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { query, tx, seed, hash, id, record, stages, findLogin } from "./db.mjs";
import { storePrivateFile, signPrivateFile } from "./storage.mjs";
import { whatsappAdapter, aiAdapter } from "./adapters.mjs";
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
const digest = (s) => createHash("sha256").update(s).digest("hex");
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
  if (!uid || !Number.isFinite(exp) || exp <= Date.now()) return null;
  const expected = createHmac("sha256", sessionSecret())
    .update(`${uid}.${expStr}`)
    .digest("hex");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b) ? uid : null;
};
const sessions = new Map();
app.use("/api", async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  try {
    await seed();
  } catch (e) {
    return res.status(500).json({ error: e.message || "Database setup failed." });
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
  req.token = digest(rawToken);
  req.user = (
    await query(
      "select u.id,u.company,u.name,u.email,u.role from sessions s join users u on u.id=s.uid where s.token=$1 and s.expires>now() and u.active",
      [req.token],
    )
  )[0];
  if (!req.user && process.env.VERCEL && !process.env.DATABASE_URL && rawToken) {
    const uid = verifySignedToken(rawToken);
    if (uid) {
      req.user = (
        await query(
          "select id,company,name,email,role from users where id=$1 and active",
          [uid],
        )
      )[0];
    }
  }
  next();
});
app.post("/api/login", async (req, res) => {
  const key = req.ip,
    attempts = sessions.get(key) || [];
  const recent = attempts.filter((t) => t > Date.now() - 600000);
  if (recent.length >= 15) fail(429, "Too many attempts. Try again later.");
  const u = await findLogin(clean(req.body.email).toLowerCase());
  if (!u) {
    sessions.set(key, [...recent, Date.now()]);
    fail(401, "Check your work email.");
  }
  const stateless = Boolean(process.env.VERCEL && !process.env.DATABASE_URL);
  const token = stateless
    ? signToken(u.id, Date.now() + 28800000)
    : randomBytes(32).toString("hex");
  await query("insert into sessions values($1,$2,now()+interval '8 hours')", [
    digest(token),
    u.id,
  ]);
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
  await query("delete from sessions where token=$1", [req.token]);
  res.clearCookie("sid", { path: "/" });
  res.json({ ok: true });
});
const visible = async (q, u) =>
  q(
    "select id,owner,phone,data,created from customers where company=$1 and not archived and ($2 or owner=$3) order by created desc",
    [u.company, u.role === "Admin", u.id],
  );
app.get("/api/workspace", async (req, res) => {
  const u = req.user,
    admin = u.role === "Admin";
  const [customers, records, staff, companies] = await Promise.all([
    visible(query, u),
    query(
      `select r.id,r.customer,r.author,r.created,r.kind,r.data from records r left join customers c on c.id=r.customer where r.company=$1 and (r.customer is null or not c.archived) and ($2 or c.owner=$3 or r.kind in ('Property','Template','Import') or (r.kind='Campaign' and r.author=$3)) order by r.created desc`,
      [u.company, admin, u.id],
    ),
    query(
      "select id,name,email,role,active from users where company=$1 and ($2 or id=$3) order by name",
      [u.company, admin, u.id],
    ),
    query("select settings from companies where id=$1", [u.company]),
  ]);
  if (!admin) {
    const ids = new Set(customers.map((c) => c.id));
    for (const r of records)
      if (r.kind === "Campaign")
        r.data.recipients = r.data.recipients.filter((cid) => ids.has(cid));
  }
  res.json({
    user: u,
    customers: customers.map(({ data, ...c }) => ({ ...data, ...c })),
    records: records.map(({ data, ...r }) => ({ ...data, ...r })),
    staff,
    settings: companies[0].settings,
  });
});
app.get("/api/attachment/:id", async (req, res) => {
  const u = req.user;
  const rows = await query(
    `select r.data, c.owner from records r join customers c on c.id=r.customer where r.id=$1 and r.company=$2 and r.kind='Message' and not c.archived`,
    [req.params.id, u.company],
  );
  const row = rows[0];
  if (!row || (u.role !== "Admin" && row.owner !== u.id) || !row.data?.attachment)
    return res.status(404).json({ error: "Attachment unavailable." });
  const target = await signPrivateFile(row.data.attachment);
  if (!target) return res.status(404).json({ error: "Attachment unavailable." });
  if (target.startsWith("data:")) {
    const base64 = target.slice(target.indexOf(",") + 1);
    res.set("Content-Type", row.data.attachment.type);
    res.set(
      "Content-Disposition",
      `attachment; filename="${String(row.data.attachment.name || "file").replace(/"/g, "")}"`,
    );
    return res.send(Buffer.from(base64, "base64"));
  }
  return res.redirect(302, target);
});
app.post("/api/action", async (req, res) => {
  const u = req.user,
    A = u.role === "Admin",
    b = req.body,
    p = b.values || {},
    action = clean(b.action);
  const admin = () => {
    if (!A) fail(403, "Administrator access required.");
  };
  await tx(async (q) => {
    const settings = (
      await q("select settings from companies where id=$1 for update", [
        u.company,
      ])
    )[0].settings;
    const customers = await visible(q, u);
    const c = customers.find((x) => x.id === b.customer);
    const need = () => {
      if (!c) fail(404, "Customer unavailable.");
    };
    const r = b.id
      ? (
          await q("select * from records where id=$1 and company=$2", [
            b.id,
            u.company,
          ])
        )[0]
      : null;
    const log = (kind, data, customer = null) =>
      record(q, u.company, u.id, kind, data, customer);
    const update = (row, data) =>
      q("update records set data=$1 where id=$2", [
        JSON.stringify(data),
        row.id,
      ]);
    const required = (k) => {
      if (!clean(p[k])) fail(400, "Enter " + k + ".");
      return clean(p[k]);
    };
    if (action === "bulkArchive") {
      admin();
      const ids = z.array(z.string()).min(1).max(1000).parse(p.ids);
      if (ids.some((id) => !customers.some((c) => c.id === id)))
        fail(404, "Customer selection changed.");
      for (const id of ids) {
        await q(
          "update customers set archived=true where id=$1 and company=$2",
          [id, u.company],
        );
        await log("Activity", { name: "Customer archived" }, id);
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
      let added = 0;
      for (const [i, row] of incoming.entries()) {
        const phone = row.phone
          .replace(/[^0-9]/g, "")
          .replace(/^91(?=\d{10}$)/, "");
        if (!/^\d{10}$/.test(phone))
          fail(400, "Invalid phone on row " + (i + 2) + ". No rows imported.");
        const data = {
          name: row.name,
          location: row.location,
          stage: "New",
          consent: false,
          priority: "Normal",
          source: "Import",
          budget: 0,
          bhk: 0,
        };
        const inserted = await q(
          "insert into customers(id,company,data,phone) values($1,$2,$3,$4) on conflict(company,phone) do nothing returning id",
          [id(), u.company, JSON.stringify(data), phone],
        );
        added += inserted.length;
      }
      await log("Import", {
        name: clean(p.fileName) || "Customer import",
        inserted: added,
        skipped: incoming.length - added,
        total: incoming.length,
        by: u.name,
      });
      await log("Audit", {
        name:
          "Imported " +
          added +
          " customers · " +
          (incoming.length - added) +
          " duplicates skipped",
      });
    } else if (action === "customer") {
      if (b.customer) need();
      else admin();
      const d = { ...c?.data };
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
      let owner = c?.owner || null;
      if ("owner" in p) {
        admin();
        owner = p.owner || null;
        if (
          owner &&
          !(
            await q(
              "select id from users where company=$1 and id=$2 and active and role='Employee'",
              [u.company, owner],
            )
          ).length
        )
          fail(400, "Choose an active employee.");
      }
      const cid = c?.id || id();
      if (c)
        await q("update customers set data=$1,phone=$2,owner=$3 where id=$4", [
          JSON.stringify(d),
          phone,
          owner,
          cid,
        ]);
      else
        await q(
          "insert into customers(id,company,owner,phone,data) values($1,$2,$3,$4,$5)",
          [cid, u.company, owner, phone, JSON.stringify(d)],
        );
      const ownerName = owner
        ? (await q("select name from users where id=$1", [owner]))[0]?.name ||
          owner
        : "unassigned";
      await log(
        "Activity",
        {
          name: !c
            ? "Enquiry created"
            : c.owner !== owner
              ? "Lead reassigned to " + ownerName
              : c.data.stage !== d.stage
                ? "Stage changed to " + d.stage
                : "Customer updated",
        },
        cid,
      );
    } else if (action === "archive") {
      admin();
      need();
      await q("update customers set archived=true where id=$1", [c.id]);
      await log("Activity", { name: "Customer archived" }, c.id);
    } else if (action === "handover") {
      need();
      await q("update customers set data=$1 where id=$2", [
        JSON.stringify({ ...c.data, human: !!p.human }),
        c.id,
      ]);
      await log(
        "Activity",
        {
          name: p.human
            ? "Human handling enabled"
            : "Assistant handling resumed",
        },
        c.id,
      );
    } else if (
      ["Note", "Call", "Message", "Follow-up", "Visit"].includes(action)
    ) {
      need();
      if (b.id && (!r || r.customer !== c.id || r.kind !== action))
        fail(404, "Activity unavailable.");
      const d = { ...r?.data, name: required("name") };
      if (action === "Message") {
        let storedAttachment;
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
          text: d.name,
          attachment: storedAttachment,
        });
        d.direction = msgPayload.direction;
        if (msgPayload.attachment) d.attachment = msgPayload.attachment;
      }
      if (["Follow-up", "Visit"].includes(action)) {
        d.due = new Date(required("due")).toISOString();
        d.status =
          clean(p.status) || (action === "Visit" ? "Scheduled" : "Open");
        if (action === "Visit") {
          d.property = required("property");
          if (
            !(
              await q(
                "select id from records where company=$1 and id=$2 and kind='Property'",
                [u.company, d.property],
              )
            ).length
          )
            fail(400, "Invalid property");
          const conflict = await q(
            "select r.id from records r join customers c on r.customer=c.id where r.company=$1 and r.kind='Visit' and c.owner is not distinct from $2 and r.data->>'status'='Scheduled' and r.data->>'due'=$3 and r.id<>$4",
            [u.company, c.owner, d.due, r?.id || ""],
          );
          if (conflict.length && d.status === "Scheduled")
            fail(409, "This employee already has a visit at that time.");
          if (!["Scheduled", "Completed", "Cancelled"].includes(d.status))
            fail(400, "Invalid visit status");
          if (d.status === "Completed" && r?.data.status !== "Completed")
            await log(
              "Follow-up",
              {
                name: "Follow up after property visit",
                status: "Open",
                due: new Date(Date.now() + 86400000).toISOString(),
              },
              c.id,
            );
        }
      }
      if (action === "Follow-up" && !["Open", "Completed"].includes(d.status))
        fail(400, "Invalid follow-up status");
      if (r) {
        await update(r, d);
        await log(
          "Activity",
          { name: action + " updated · " + (d.status || d.name) },
          c.id,
        );
      } else await log(action, d, c.id);
    } else if (["Property", "Template", "Campaign"].includes(action)) {
      if (action !== "Campaign") admin();
      else if (!A && !settings.employeeDrafts)
        fail(403, "Employee drafts are disabled.");
      if (b.id && (!r || r.kind !== action || (!A && r.author !== u.id)))
        fail(404, "Record unavailable.");
      const d = { name: required("name") };
      if (action === "Property") {
        for (const k of [
          "location",
          "type",
          "possession",
          "availability",
          "amenities",
          "description",
        ])
          d[k] = clean(p[k]);
        for (const k of ["price", "bhk"])
          d[k] = z.coerce.number().int().positive().parse(p[k]);
      }
      if (action === "Template")
        Object.assign(d, {
          body: required("body"),
          header: clean(p.header),
          footer: clean(p.footer),
          language: required("language"),
          category: required("category"),
          status: "Demo approved",
        });
      if (action === "Campaign") {
        if (r && r.data.status !== "Draft")
          fail(409, "Only drafts can be edited.");
        const ids = z.array(z.string()).parse(p.recipients || []);
        d.recipients = customers
          .filter((x) => ids.includes(x.id) && x.data.consent)
          .map((x) => x.id);
        d.excluded = new Set(ids).size - d.recipients.length;
        d.status = "Draft";
        d.template = clean(p.template);
      }
      if (r) await update(r, d);
      else await log(action, d);
      await log("Audit", { name: action + " saved" });
    } else if (action === "syncTemplates") {
      admin();
      const syncResult = await whatsappAdapter.syncTemplates({ settings });
      settings.lastSync = syncResult.syncedAt;
      await q("update companies set settings=$1 where id=$2", [
        JSON.stringify(settings),
        u.company,
      ]);
      await log("Audit", { name: "Template library synchronized locally" });
    } else if (action === "previewAI") {
      admin();
      need();
      const replyPreview = await aiAdapter.generateReplyPreview({
        settings,
        customer: c.data,
      });
      await log("AI preview", { name: replyPreview.text }, c.id);
    } else if (action === "profile") {
      const name = required("name");
      const newPw = clean(p.newPassword);
      if (newPw) {
        const curPw = clean(p.currentPassword);
        const existing = (
          await q("select hash from users where id=$1 and company=$2", [
            u.id,
            u.company,
          ])
        )[0];
        if (
          !curPw ||
          !existing ||
          !timingSafeEqual(
            Buffer.from(hash(curPw, existing.hash.split(":")[0])),
            Buffer.from(existing.hash),
          )
        )
          fail(401, "Current password is incorrect.");
        const validPw = z.string().min(10).parse(newPw);
        await q("update users set name=$1,hash=$2 where id=$3 and company=$4", [
          name,
          hash(validPw),
          u.id,
          u.company,
        ]);
      } else {
        await q("update users set name=$1 where id=$2 and company=$3", [
          name,
          u.id,
          u.company,
        ]);
      }
      await log("Audit", { name: "Profile updated" });
    } else if (action === "retireProperty") {
      admin();
      if (r?.kind !== "Property") fail(404, "Property unavailable");
      await update(r, { ...r.data, availability: "Archived" });
      await log("Audit", { name: "Archived property " + r.data.name });
    } else if (action === "campaignStatus") {
      admin();
      if (r?.kind !== "Campaign") fail(404, "Campaign unavailable");
      const state = clean(p.status);
      const transitions = {
        Draft: ["Approved", "Cancelled"],
        Approved: ["Scheduled", "Simulated delivery", "Paused", "Cancelled"],
        Scheduled: ["Simulated delivery", "Paused", "Cancelled"],
        Paused: ["Approved", "Cancelled"],
      };
      if (!transitions[r.data.status]?.includes(state))
        fail(400, "Invalid campaign transition.");
      let d = { ...r.data, status: state };
      if (
        state === "Approved" &&
        (!r.data.recipients.length ||
          !(
            await q(
              "select id from records where id=$1 and company=$2 and kind='Template'",
              [r.data.template || "", u.company],
            )
          ).length)
      )
        fail(
          400,
          "Select a template and at least one consenting recipient before approval.",
        );
      if (state === "Scheduled") {
        const t = Date.parse(p.due);
        if (!Number.isFinite(t) || t <= Date.now())
          fail(400, "Choose a future delivery time.");
        d.scheduled = new Date(t).toISOString();
      }
      if (
        state === "Simulated delivery" &&
        r.data.status === "Scheduled" &&
        Date.parse(r.data.scheduled) > Date.now()
      )
        fail(409, "The scheduled delivery time has not arrived.");
      if (state === "Simulated delivery") {
        const author = (
          await q("select role from users where id=$1", [r.author])
        )[0];
        const eligible = customers.filter(
          (c) =>
            d.recipients.includes(c.id) &&
            c.data.consent &&
            (author.role === "Admin" || c.owner === r.author),
        );
        if (!eligible.length) fail(400, "No eligible recipients.");
        const today = new Date().toLocaleDateString("en-CA", {
          timeZone: "Asia/Kolkata",
        });
        const usage = await q(
          "select coalesce(sum((data->>'delivered')::int),0) as n from records where company=$1 and kind='Campaign' and data->>'day'=$2",
          [u.company, today],
        );
        if (Number(usage[0].n) + eligible.length > settings.cap)
          fail(409, "Daily campaign cap reached.");
        const delivery = await whatsappAdapter.deliverCampaign({
          campaign: d,
          eligibleCustomers: eligible,
        });
        Object.assign(d, {
          day: today,
          delivered: delivery.delivered,
          excluded: delivery.excluded,
          recipients: delivery.recipients,
        });
      }
      await update(r, d);
      await log("Audit", { name: r.data.name + " · " + state });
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
      await q("update companies set settings=$1 where id=$2", [
        JSON.stringify(settings),
        u.company,
      ]);
      await log("Audit", { name: "Workspace settings updated" });
    } else if (action === "employee") {
      admin();
      const name = required("name"),
        email = z.email().parse(p.email).toLowerCase();
      if (b.id) {
        if (
          !(
            await q(
              "select id from users where id=$1 and company=$2 and role='Employee'",
              [b.id, u.company],
            )
          ).length
        )
          fail(404, "Employee unavailable");
        if (!p.active && customers.some((c) => c.owner === b.id))
          fail(409, "Reassign this employee’s leads first.");
        await q("update users set name=$1,email=$2,active=$3 where id=$4", [
          name,
          email,
          !!p.active,
          b.id,
        ]);
        if (!p.active) await q("delete from sessions where uid=$1", [b.id]);
      } else {
        if (
          (
            await q(
              "select id from users where company=$1 and role='Employee'",
              [u.company],
            )
          ).length >= 10
        )
          fail(409, "Employee limit reached");
        const pw = z.string().min(10).parse(p.password);
        await q(
          "insert into users(id,company,email,name,role,hash) values($1,$2,$3,$4,'Employee',$5)",
          [id(), u.company, email, name, hash(pw)],
        );
      }
      await log("Audit", { name: "Employee details saved" });
    } else if (action === "export") {
      admin();
      await log("Audit", { name: "Customer directory exported" });
    } else fail(400, "Unknown action");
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
  res
    .status(status)
    .json({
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
  if (process.env.NODE_ENV !== "production" && process.env.SERVE_BUILD !== "1") {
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
