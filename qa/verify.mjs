import { verifyWorkflows } from "./workflows.mjs";
import { chromium } from "playwright";
import { match } from "../src/model.ts";
import assert from "node:assert/strict";
import { mkdir, readdir, access } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
const prefs = {
    location: "Thane",
    budget: 9000000,
    bhk: 2,
    type: "Apartment",
    possession: "Ready",
    amenities: "Parking,Garden",
  },
  weights = [30, 25, 15, 10, 10, 10];
assert.equal(match(prefs, { ...prefs, price: 8000000 }, weights).score, 100);
assert.equal(
  match(prefs, { ...prefs, price: 10000000, amenities: "Parking" }, weights)
    .score,
  65,
);
assert.equal(match({}, {}, weights).score, 0);
const dir = ".data/qa-" + randomUUID(),
  port = 4197,
  url = "http://127.0.0.1:" + port,
  pw = randomUUID();
const server = spawn(process.execPath, ["server/app.mjs"], {
  env: {
    ...process.env,
    SERVE_BUILD: "1",
    PORT: String(port),
    DATABASE_URL: "",
    DATA_DIR: dir,
    DEMO_PASSWORD: pw,
  },
  stdio: "inherit",
  windowsHide: true,
});
let browser;
try {
  let ready = false;
  for (let i = 0; i < 180; i++) {
    try {
      if ((await fetch(url + "/api/workspace")).status === 401) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  assert(ready);
  let exe = process.env.CHROMIUM_PATH || chromium.executablePath();
  try {
    await access(exe);
  } catch {
    const base = path.join(process.env.LOCALAPPDATA || "", "ms-playwright");
    const dirs = await readdir(base);
    exe = path.join(
      base,
      dirs
        .filter((n) => /^chromium-\d+$/.test(n))
        .sort()
        .at(-1),
      "chrome-win64",
      "chrome.exe",
    );
  }
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const page = await browser.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const routes = [
    "overview",
    "my-workspace",
    "whatsapp-connection",
    "shared-inbox",
    "customers",
    "customer/00000000-0000-4000-a000-000000000001",
    "lead-pipeline",
    "property-inventory",
    "property-matching",
    "ai-replies",
    "campaigns",
    "templates",
    "follow-ups",
    "site-visits",
    "employees",
    "lead-sources",
    "team-performance",
    "campaign-analytics",
    "message-usage",
    "reactivation",
    "response-monitoring",
    "lost-leads",
    "company-settings",
    "permissions",
  ];
  await mkdir("qa/screenshots", { recursive: true });
  for (const [label, width, height] of [
    ["desktop", 1440, 900],
    ["tablet", 820, 1180],
    ["mobile", 390, 844],
  ]) {
    await page.context().clearCookies();
    await page.setViewportSize({ width, height });
    await page.goto(url);
    await page.getByLabel("Work email").waitFor();
    await page.screenshot({ path: "qa/screenshots/" + label + "-login.png" });
    await page.getByLabel("Work email").fill("admin@subhak.example");
    await page.locator("input[name=password]").fill(pw);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("heading", { name: "Workspace overview" }).waitFor();
    for (const destination of routes) {
      await page.goto(url + "/#/" + destination);
      await page.waitForFunction((d) => {
        const title = document.querySelector(".top strong")?.textContent;
        return (
          title &&
          (d.startsWith("customer/")
            ? title === "Customer profile"
            : title.toLowerCase().replaceAll(" ", "-") === d)
        );
      }, destination);
      await page.evaluate(async () => {
        await Promise.all(
          Array.from(document.images)
            .filter((i) => i.getBoundingClientRect().top < innerHeight)
            .map((i) => i.decode()),
        );
      });
      await page.screenshot({
        path:
          "qa/screenshots/" +
          label +
          "-" +
          destination.replace("/", "-") +
          ".png",
      });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        label + ": overflow " + destination,
      );
    }
    console.log(label + " · all 25 screen captures passed");
  }
  await page.goto(url + "/#/customers");
  await page.getByRole("button", { name: "Add customer" }).click();
  await page.getByLabel("Full name").fill("Test Enquiry");
  await page.getByLabel("Mobile number").fill("0007070707");
  await page.getByLabel("Preferred location").fill("Thane");
  await page.getByLabel("Budget (₹)").fill("8000000");
  await page.getByLabel("Assigned employee").selectOption("00000000-0000-4000-8000-000000000001");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.getByRole("link", { name: /Test Enquiry/ }).click();
  await page.getByRole("heading", { name: "Test Enquiry" }).waitFor();
  const admin = page.request;
  const state = async (client) =>
    await (await client.get(url + "/api/workspace")).json();
  const post = (client, action, data = {}) =>
    client.post(url + "/api/action", { data: { action, ...data } });
  const c = (await state(admin)).customers.find(
    (r) => r.name === "Test Enquiry",
  );
  assert(c);
  const emp = await browser.newContext();
  await emp.request.post(url + "/api/login", {
    data: { email: "rohan@subhak.example", password: pw },
  });
  const e = emp.request;
  assert((await state(e)).customers.every((r) => r.owner === "00000000-0000-4000-8000-000000000001"));
  assert.equal(
    (
      await post(e, "Call", { customer: c.id, values: { name: "Test call" } })
    ).status(),
    200,
  );
  assert.equal(
    (
      await post(e, "customer", { customer: c.id, values: { stage: "Lost" } })
    ).status(),
    400,
  );
  assert.equal(
    (
      await post(e, "Visit", {
        customer: c.id,
        values: {
          name: "Tour complete",
          due: new Date().toISOString(),
          property: (await state(e)).records.find((r) => r.kind === "Property")
            .id,
          status: "Completed",
        },
      })
    ).status(),
    200,
  );
  assert(
    (await state(e)).records.some(
      (r) => r.customer === c.id && r.kind === "Follow-up",
    ),
  );
  assert.equal((await post(e, "export")).status(), 403);
  assert.equal(
    (
      await post(admin, "customer", { customer: c.id, values: { owner: "00000000-0000-4000-8000-000000000002" } })
    ).status(),
    200,
  );
  assert(!(await state(e)).customers.some((r) => r.id === c.id));
  assert(!(await state(e)).records.some((r) => r.customer === c.id));
  assert.equal(
    (
      await post(e, "Note", { customer: c.id, values: { name: "Denied" } })
    ).status(),
    404,
  );
  assert.equal(
    (
      await post(admin, "customer", {
        values: { name: "Duplicate", phone: c.phone, stage: "New" },
      })
    ).status(),
    409,
  );
  await page.goto(url + "/#/campaigns");
  await page.getByRole("button", { name: "Create draft" }).click();
  await page.getByLabel("Campaign name").fill("QA audience");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Select eligible" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  const camp = (await state(admin)).records.find(
    (r) => r.name === "QA audience",
  );
  assert(camp.recipients.length > 0);
  assert.equal(
    (
      await post(e, "campaignStatus", {
        id: camp.id,
        values: { status: "Approved" },
      })
    ).status(),
    403,
  );
  assert.equal(
    (
      await post(admin, "campaignStatus", {
        id: camp.id,
        values: { status: "Approved" },
      })
    ).status(),
    200,
  );
  assert.equal(
    (
      await post(admin, "campaignStatus", {
        id: camp.id,
        values: { status: "Simulated delivery" },
      })
    ).status(),
    200,
  );
  assert.equal(
    (await state(admin)).records.find((r) => r.id === camp.id).delivered,
    camp.recipients.length,
  );
  assert.equal(
    (
      await post(admin, "import", {
        values: {
          rows: [
            { name: "Imported", phone: "0001111111", location: "Thane" },
            { name: "Duplicate", phone: "0001111111", location: "Thane" },
          ],
        },
      })
    ).status(),
    200,
  );
  const imported = (await state(admin)).customers.filter(
    (r) => r.phone === "0001111111",
  );
  assert.equal(imported.length, 1);
  assert.equal(imported[0].consent, false);
  assert.equal(
    (
      await post(admin, "settings", {
        values: { weights: [10, 10, 10, 10, 10, 10] },
      })
    ).status(),
    400,
  );
  await verifyWorkflows({ page, url, pw, admin, e, post, state });
  await e.post(url + "/api/logout");
  assert.equal((await e.get(url + "/api/workspace")).status(), 401);
  assert.deepEqual(errors, []);
  console.log(
    "Customer creation, persistence, calls, loss validation, visit completion, follow-up creation, de-duplication, reassignment, session and role checks passed.",
  );
} finally {
  await browser?.close();
  server.kill();
}
