import assert from "node:assert/strict";
export async function verifyWorkflows({
  page,
  url,
  pw,
  admin,
  e,
  post,
  state,
}) {
  const previous = await state(admin),
    lead = previous.customers.find((c) => c.owner === "u1" && c.consent);
  const assertSaved = async (promise) => {
    const r = await promise;
    assert.equal(r.status(), 200, await r.text());
  };
  await assertSaved(
    post(admin, "employee", {
      values: {
        name: "Demo colleague",
        email: "colleague@subhak.example",
        password: pw,
      },
    }),
  );
  const newStaff = (await state(admin)).staff.find(
    (s) => s.email === "colleague@subhak.example",
  );
  await assertSaved(
    post(admin, "employee", {
      id: newStaff.id,
      values: {
        name: "Updated colleague",
        email: newStaff.email,
        active: false,
      },
    }),
  );
  assert.equal(
    (
      await post(admin, "employee", {
        id: "u1",
        values: {
          name: "Rohan Shah",
          email: "rohan@subhak.example",
          active: false,
        },
      })
    ).status(),
    409,
  );
  await assertSaved(
    post(admin, "Property", {
      values: {
        name: "QA property",
        price: 5200000,
        bhk: 2,
        location: "Thane",
        type: "Apartment",
        possession: "Ready",
        availability: "Available",
      },
    }),
  );
  const prop = (await state(admin)).records.find(
    (r) => r.name === "QA property",
  );
  await assertSaved(post(admin, "retireProperty", { id: prop.id }));
  await assertSaved(
    post(e, "Message", { customer: lead.id, values: { name: "Demo reply" } }),
  );
  await assertSaved(
    post(e, "handover", { customer: lead.id, values: { human: true } }),
  );
  assert.equal(
    (await state(admin)).customers.find((c) => c.id === lead.id).human,
    true,
  );
  const due = new Date(Date.now() + 7200000).toISOString();
  await assertSaved(
    post(e, "Follow-up", {
      customer: lead.id,
      values: { name: "QA reminder", due, status: "Open" },
    }),
  );
  const task = (await state(admin)).records.find(
    (r) => r.name === "QA reminder",
  );
  await assertSaved(
    post(e, "Follow-up", {
      id: task.id,
      customer: lead.id,
      values: { name: "Updated reminder", due, status: "Completed" },
    }),
  );
  assert.equal(
    (await state(e)).records.find((r) => r.id === task.id).status,
    "Completed",
  );
  await assertSaved(
    post(admin, "settings", { values: { employeeDrafts: false } }),
  );
  assert.equal(
    (
      await post(e, "Campaign", {
        values: { name: "Disabled draft", recipients: [lead.id] },
      })
    ).status(),
    403,
  );
  await assertSaved(
    post(admin, "settings", { values: { employeeDrafts: true } }),
  );
  await assertSaved(
    post(e, "Campaign", {
      values: {
        name: "Limited audience",
        recipients: previous.customers.map((c) => c.id),
        template: previous.records.find((r) => r.kind === "Template").id,
      },
    }),
  );
  const limited = (await state(e)).records.find(
    (r) => r.name === "Limited audience",
  );
  assert(limited.recipients.length > 0);
  assert(
    limited.recipients.every((id) =>
      previous.customers.some(
        (c) => c.id === id && c.owner === "u1" && c.consent,
      ),
    ),
  );
  await page.goto(url + "/#/customers");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page
    .getByLabel("Customer file")
    .setInputFiles({
      name: "leads.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("Name,Phone,City\nMapped lead,0001115000,Thane"),
    });
  await page.getByLabel("Location column").selectOption("2");
  await page.getByRole("button", { name: "Import customers" }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert(
    (await state(admin)).customers.some(
      (c) => c.name === "Mapped lead" && !c.consent && c.location === "Thane",
    ),
  );
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Open menu" }).waitFor();
  await page.reload();
  await page.getByRole("heading", { name: "Customers", exact: true }).waitFor();
  console.log(
    "Employee lifecycle, property archive, inbox handover, follow-up completion, campaign permissions, CSV field mapping, mobile menu and session refresh passed.",
  );
}
