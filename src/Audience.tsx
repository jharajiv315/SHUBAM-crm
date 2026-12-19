import React, { useState } from "react";
import { Workspace, match, money } from "./model";

const fieldLabels: Record<string, string> = {
  location: "Location",
  bhk: "Bedrooms",
  type: "Property type",
  intent: "Requirement",
  stage: "Stage",
  priority: "Priority",
  owner: "Assigned employee",
};

export function Audience({
  db,
  ids,
  change,
}: {
  db: Workspace;
  ids: string[];
  change: (v: string[]) => void;
}) {
  const [filters, filter] = useState<Record<string, string>>({});
  const eligible = db.customers.filter((c) => c.consent),
    keys = [
      "location",
      "bhk",
      "type",
      "intent",
      "stage",
      "priority",
      ...(db.user.role === "Admin" ? ["owner"] : []),
    ];
  const visible = db.customers.filter(
    (c) =>
      keys.every((k) => !filters[k] || String(c[k]) === filters[k]) &&
      (!filters.max || c.budget <= Number(filters.max)) &&
      (!filters.property ||
        match(
          c,
          db.records.find((p) => p.id === filters.property)!,
          db.settings.weights,
        ).score >= 75),
  );
  const visibleEligible = visible.filter((c) => eligible.includes(c));
  const update = (k: string, v: string) => filter({ ...filters, [k]: v });

  return (
    <fieldset className="audienceBox">
      <legend>Campaign audience</legend>
      <details>
        <summary>Audience filters</summary>
        <div className="audienceFilters">
          {keys.map((k) => (
            <label key={k}>
              {fieldLabels[k] || k}
              <select
                value={filters[k] || ""}
                onChange={(e) => update(k, e.target.value)}
              >
                <option value="">All</option>
                {[
                  ...new Set(db.customers.map((c) => c[k]).filter(Boolean)),
                ].map((v) => (
                  <option key={v} value={v}>
                    {k === "owner" ? db.staff.find((s) => s.id === v)?.name : v}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label>
            Maximum budget (₹)
            <input
              type="number"
              min="0"
              value={filters.max || ""}
              onChange={(e) => update("max", e.target.value)}
            />
          </label>
          <label>
            Property match (75%+)
            <select
              value={filters.property || ""}
              onChange={(e) => update("property", e.target.value)}
            >
              <option value="">All</option>
              {db.records
                .filter((r) => r.kind === "Property")
                .map((r) => (
                  <option value={r.id} key={r.id}>
                    {r.name}
                  </option>
                ))}
            </select>
          </label>
        </div>
      </details>
      <div className="audienceBar">
        <small>
          {visibleEligible.length} eligible ·{" "}
          {visible.filter((c) => !c.consent).length} excluded · {ids.length}{" "}
          selected
        </small>
        <div className="tools">
          <button
            type="button"
            onClick={() =>
              change([...new Set([...ids, ...visibleEligible.map((c) => c.id)])])
            }
          >
            Select eligible
          </button>
          <button type="button" onClick={() => change([])}>
            Clear
          </button>
        </div>
      </div>
      <div className="audienceList">
        {visibleEligible.map((c) => (
          <label className="check" key={c.id}>
            <input
              type="checkbox"
              checked={ids.includes(c.id)}
              onChange={(e) =>
                change(
                  e.target.checked
                    ? [...ids, c.id]
                    : ids.filter((id) => id !== c.id),
                )
              }
            />
            <span>
              {c.name}
              <small>
                {c.location} · {money(c.budget)}
              </small>
            </span>
          </label>
        ))}
        {!visibleEligible.length && (
          <p className="empty">No consenting customers match these filters.</p>
        )}
      </div>
    </fieldset>
  );
}
