import React, { useState, useRef, useEffect } from "react";
import { Audience } from "./Audience";
import { Upload, X } from "lucide-react";
import { Row, Workspace, api, stages } from "./model";

export interface Edit {
  kind: string;
  row?: Row;
  customer?: string;
  initial?: Row;
}

const settingsKinds = [
  "Company settings",
  "Permissions",
  "AI replies",
  "WhatsApp connection",
  "Matching weights",
];

function modalTitle(kind: string, hasId: boolean) {
  if (settingsKinds.includes(kind) || kind === "Schedule campaign") return kind;
  const lower = kind.toLowerCase();
  return (hasId ? "Edit " : "New ") + lower;
}

export function Editor({
  edit,
  db,
  close,
  saved,
}: {
  edit: Edit;
  db: Workspace;
  close: () => void;
  saved: () => Promise<void>;
}) {
  const { kind, row = {}, customer, initial = {} } = edit,
    A = db.user.role === "Admin",
    props = db.records.filter((r) => r.kind === "Property");
  const dlg = useRef<HTMLDialogElement>(null);
  const [v, set] = useState<Row>({
    ...{
      stage: "New",
      priority: "Normal",
      source: "Website",
      type: "Apartment",
      intent: "Buy",
      bhk: 2,
      possession: "Ready",
      availability: "Available",
      category: "Marketing",
      language: "English",
      active: true,
      recipients: [],
      customer: customer || db.customers[0]?.id,
      property: props[0]?.id,
      template: db.records.find((r) => r.kind === "Template")?.id,
      status: kind === "Visit" ? "Scheduled" : "Open",
    },
    ...row,
    ...initial,
    due: row.due
      ? new Date(
          new Date(row.due).getTime() - new Date().getTimezoneOffset() * 60000,
        )
          .toISOString()
          .slice(0, 16)
      : "",
  });
  const [step, setStep] = useState(0);
  const [logoName, setLogoName] = useState("");
  const [err, error] = useState(""),
    [busy, working] = useState(false);

  useEffect(() => {
    dlg.current?.showModal();
  }, []);

  const put = (k: string, val: any) => set({ ...v, [k]: val });

  function field(
    k: string,
    label: string,
    type = "text",
    options?: any[],
    required = true,
  ) {
    if (type === "checkbox") {
      return (
        <label key={k} className="checkField fullField">
          <input
            type="checkbox"
            checked={!!v[k]}
            onChange={(e) => put(k, e.target.checked)}
          />
          <span>{label}</span>
        </label>
      );
    }
    return (
      <label key={k} className={type === "textarea" ? "fullField" : undefined}>
        {label}
        {options ? (
          <select
            value={v[k] ?? ""}
            onChange={(e) => put(k, e.target.value)}
            required={required}
          >
            {options.map((o) => {
              const [key, name] = Array.isArray(o) ? o : [o, o];
              return (
                <option key={key} value={key}>
                  {name}
                </option>
              );
            })}
          </select>
        ) : type === "textarea" ? (
          <textarea
            required={required}
            value={v[k] || ""}
            onChange={(e) => put(k, e.target.value)}
          />
        ) : (
          <input
            type={type}
            min={type === "number" ? 0 : undefined}
            required={required}
            value={v[k] ?? ""}
            onChange={(e) => put(k, e.target.value)}
          />
        )}
      </label>
    );
  }

  const sel = (k: string, l: string, o: any[], req = true) =>
    field(k, l, "text", o, req);
  const person = () =>
    sel(
      "customer",
      "Customer",
      db.customers.map((c) => [c.id, c.name]),
    );
  const action =
    kind === "Customer"
      ? "customer"
      : kind === "Profile"
        ? "profile"
        : kind === "Employee"
          ? "employee"
          : kind === "Schedule campaign"
            ? "campaignStatus"
            : settingsKinds.includes(kind)
              ? "settings"
              : kind;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (kind === "Campaign" && step < 3) {
      setStep(step + 1);
      return;
    }
    working(true);
    error("");
    try {
      const vals = { ...v };
      if (kind === "Customer" && !A) delete vals.owner;
      if (kind === "Schedule campaign") {
        vals.due = new Date(v.due).toISOString();
        vals.status = "Scheduled";
      }
      if (kind === "Visit" || kind === "Follow-up")
        vals.due = new Date(v.due).toISOString();
      if (kind === "Matching weights")
        vals.weights = [
          "Budget",
          "Location",
          "BHK",
          "Property type",
          "Possession",
          "Amenities",
        ].map((k) => Number(v[k]));
      await api("action", {
        action,
        id: kind === "Customer" ? undefined : row.id,
        customer: kind === "Customer" ? row.id : customer || v.customer,
        values: vals,
      });
      await saved();
      close();
    } catch (e: any) {
      error(e.message);
    } finally {
      working(false);
    }
  }

  const templatePreview =
    kind === "Campaign" && step >= 2
      ? db.records
          .find((r) => r.id === v.template)
          ?.body?.replaceAll(
            "{{name}}",
            db.customers.find((c) => v.recipients.includes(c.id))?.name ||
              "Customer",
          )
      : "";

  return (
    <dialog ref={dlg} onCancel={close} aria-labelledby="editTitle">
      <form className="modalBody" onSubmit={submit}>
        <header>
          <div>
            <small>SUBHAK WORKSPACE</small>
            <h2 id="editTitle">{modalTitle(kind, !!row.id)}</h2>
          </div>
          <button
            type="button"
            className="iconBtn"
            aria-label="Close"
            onClick={close}
          >
            <X size={18} />
          </button>
        </header>
        <div className="fields">
          {kind === "Customer" && (
            <>
              {field("name", "Full name")}
              {field("phone", "Mobile number", "tel")}
              {field("location", "Preferred location")}
              {field("budget", "Budget (₹)", "number")}
              {field("bhk", "Bedrooms", "number")}
              {sel("intent", "Requirement", ["Buy", "Rent"])}
              {sel("type", "Property type", [
                "Apartment",
                "Villa",
                "Plot",
                "Office",
              ])}
              {sel("possession", "Possession", ["Ready", "Under construction"])}
              {field("amenities", "Amenities", "text", undefined, false)}
              {sel("priority", "Priority", ["Normal", "High", "Hot"])}
              {sel("source", "Lead source", [
                ...new Set(
                  [
                    ...(
                      db.settings.sources ||
                      "Website,Referral,Walk-in,WhatsApp,Employee,Other"
                    )
                      .split(",")
                      .map((s: string) => s.trim())
                      .filter(Boolean),
                    v.source,
                  ].filter(Boolean),
                ),
              ])}
              {sel("stage", "Stage", stages)}
              {v.stage === "Lost" &&
                sel("lossReason", "Loss reason", [
                  ["", "Select reason"],
                  "Budget issue",
                  "Location mismatch",
                  "Pricing",
                  "Competitor",
                  "No response",
                  "Property unavailable",
                  "Postponed decision",
                  "Other",
                ])}
              {A &&
                sel(
                  "owner",
                  "Assigned employee",
                  [
                    ["", "Unassigned"],
                    ...db.staff
                      .filter((s) => s.role === "Employee" && s.active)
                      .map((s) => [s.id, s.name]),
                  ],
                  false,
                )}
              {field("consent", "Marketing consent recorded", "checkbox")}
            </>
          )}
          {["Note", "Call", "Message", "Follow-up", "Visit"].includes(kind) && (
            <>
              {!customer && person()}
              {field(
                "name",
                kind === "Call"
                  ? "Call outcome"
                  : kind === "Visit"
                    ? "Visit details / feedback"
                    : kind === "Follow-up"
                      ? "Task"
                      : "Text",
                "textarea",
              )}
              {["Visit", "Follow-up"].includes(kind) && (
                <>
                  {field("due", "Date and time (local)", "datetime-local")}
                  {sel(
                    "status",
                    "Status",
                    kind === "Visit"
                      ? ["Scheduled", "Completed", "Cancelled"]
                      : ["Open", "Completed"],
                  )}
                </>
              )}
              {kind === "Visit" &&
                sel(
                  "property",
                  "Property",
                  props.map((p) => [p.id, p.name]),
                )}
            </>
          )}
          {kind === "Property" && (
            <>
              {field("name", "Property name")}
              {field("location", "Location")}
              {field("price", "Price (₹)", "number")}
              {field("bhk", "Bedrooms", "number")}
              {sel("type", "Type", ["Apartment", "Villa", "Plot", "Office"])}
              {sel("possession", "Possession", ["Ready", "Under construction"])}
              {sel("availability", "Availability", [
                "Available",
                "Reserved",
                "Sold",
              ])}
              {field("amenities", "Amenities", "text", undefined, false)}
              {field(
                "description",
                "Description",
                "textarea",
                undefined,
                false,
              )}
            </>
          )}
          {kind === "Schedule campaign" && (
            <>
              {field("due", "Schedule for (local time)", "datetime-local")}
              <p className="hintBanner">
                After this time, an administrator can run simulated delivery.
              </p>
            </>
          )}
          {kind === "Template" && (
            <>
              {field("name", "Template name")}
              {sel("category", "Category", ["Marketing", "Utility"])}
              {field("language", "Language")}
              {field("header", "Header", "text", undefined, false)}
              {field("body", "Message body", "textarea")}
              {field("footer", "Footer", "text", undefined, false)}
            </>
          )}
          {kind === "Campaign" && (
            <>
              <div className="wizardSteps">
                <span>
                  Step {step + 1} of 4 ·{" "}
                  {
                    [
                      "Campaign details",
                      "Audience selection",
                      "Template and preview",
                      "Review draft",
                    ][step]
                  }
                </span>
                <div className="stepTrack" aria-hidden="true">
                  {[0, 1, 2, 3].map((i) => (
                    <i key={i} className={i <= step ? "done" : ""} />
                  ))}
                </div>
              </div>
              {step === 0 && field("name", "Campaign name")}
              {step === 1 && (
                <Audience
                  db={db}
                  ids={v.recipients}
                  change={(ids) => put("recipients", ids)}
                />
              )}
              {step === 2 &&
                sel(
                  "template",
                  "Template",
                  db.records
                    .filter((r) => r.kind === "Template")
                    .map((r) => [r.id, r.name]),
                )}
              {step >= 2 && templatePreview && (
                <div className="previewCard">
                  <small>Message preview</small>
                  <p>{templatePreview}</p>
                </div>
              )}
              {step === 3 && (
                <p className="hintBanner">
                  <strong>{v.name}</strong> · {v.recipients.length} consenting
                  recipients. Administrator approval is required for simulated
                  delivery.
                </p>
              )}
            </>
          )}
          {kind === "Profile" && (
            <>
              {field("name", "Display name")}
              {field(
                "currentPassword",
                "Current password (only if changing password)",
                "password",
                undefined,
                false,
              )}
              {field(
                "newPassword",
                "New password (10+ characters, optional)",
                "password",
                undefined,
                false,
              )}
            </>
          )}
          {kind === "Employee" && (
            <>
              {field("name", "Full name")}
              {field("email", "Work email", "email")}
              {row.id
                ? field("active", "Active account", "checkbox")
                : field(
                    "password",
                    "Initial password (10+ characters)",
                    "password",
                  )}
            </>
          )}
          {kind === "Company settings" && (
            <>
              {field("name", "Company name")}
              {field("contact", "Contact email", "email", undefined, false)}
              {field(
                "address",
                "Business address",
                "textarea",
                undefined,
                false,
              )}
              {field(
                "sources",
                "Lead sources (comma-separated)",
                "text",
                undefined,
                false,
              )}
              {field("cap", "Daily campaign cap", "number")}
              {field("warning", "Warning threshold", "number")}
              <label className="fullField">
                Company logo (PNG or JPEG)
                <span className="filePick">
                  <Upload size={15} />
                  <span>
                    {logoName ||
                      (v.logo ? "Logo configured · replace file" : "Choose PNG or JPEG (max 200 KB)")}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    className="srOnlyInput"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (
                        f.size > 200000 ||
                        !["image/png", "image/jpeg"].includes(f.type)
                      ) {
                        error("Choose a PNG or JPEG under 200 KB.");
                        return;
                      }
                      setLogoName(f.name);
                      const r = new FileReader();
                      r.onload = () => put("logo", r.result);
                      r.readAsDataURL(f);
                    }}
                  />
                </span>
              </label>
              {field(
                "reminders",
                "Show in-app follow-up reminders",
                "checkbox",
              )}
            </>
          )}
          {kind === "Permissions" && (
            <>
              {field("sla", "First-response SLA (minutes)", "number")}
              {field(
                "employeeDrafts",
                "Allow employee campaign drafts",
                "checkbox",
              )}
            </>
          )}
          {kind === "WhatsApp connection" &&
            field("connected", "Enable simulated connection", "checkbox")}
          {kind === "AI replies" && (
            <>
              {field("ai", "Enable simulated assistant", "checkbox")}
              {field("greeting", "Greeting", "textarea")}
              {field(
                "collect",
                "Information collection preferences",
                "text",
                undefined,
                false,
              )}
              {field(
                "escalation",
                "Escalation preferences (saved for integration)",
                "text",
                undefined,
                false,
              )}
            </>
          )}
          {kind === "Matching weights" && (
            <>
              <p className="hintBanner">
                Weights must total 100%. Current total:{" "}
                <strong>
                  {[
                    "Budget",
                    "Location",
                    "BHK",
                    "Property type",
                    "Possession",
                    "Amenities",
                  ].reduce((sum, k) => sum + (Number(v[k]) || 0), 0)}
                  %
                </strong>
              </p>
              {[
                "Budget",
                "Location",
                "BHK",
                "Property type",
                "Possession",
                "Amenities",
              ].map((k) => field(k, k + " (%)", "number"))}
            </>
          )}
          {err && <p role="alert">{err}</p>}
        </div>
        <footer>
          {kind === "Campaign" && step > 0 && (
            <button type="button" onClick={() => setStep(step - 1)}>
              Back
            </button>
          )}
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {busy
              ? "Saving…"
              : kind === "Campaign" && step < 3
                ? "Continue"
                : "Save changes"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
