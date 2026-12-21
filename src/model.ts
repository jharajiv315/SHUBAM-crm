export const groups = [
  [
    "Workspace",
    "Overview",
    "My workspace",
    "My profile",
    "Customers",
    "Lead pipeline",
    "Follow-ups",
    "Site visits",
  ],
  ["Properties", "Property inventory", "Property matching"],
  [
    "Communication",
    "Shared inbox",
    "Campaigns",
    "Templates",
    "AI replies",
    "WhatsApp connection",
  ],
  [
    "Insights",
    "Lead sources",
    "Team performance",
    "Campaign analytics",
    "Message usage",
    "Reactivation",
    "Response monitoring",
    "Lost leads",
  ],
  ["Administration", "Employees", "Company settings", "Permissions"],
];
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
export const slug = (s: string) => s.toLowerCase().replaceAll(" ", "-");
export const money = (n: number) =>
  n >= 1e7
    ? "₹" + +(n / 1e7).toFixed(2) + " Cr"
    : "₹" + +(n / 1e5).toFixed(2) + " L";
export const date = (v: string) =>
  v
    ? new Date(v).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        timeZone: "Asia/Kolkata",
      })
    : "—";
export const when = (v: string) =>
  v
    ? new Date(v).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Kolkata",
      })
    : "—";
export const initials = (s: string) =>
  s
    .split(" ")
    .map((x) => x[0])
    .slice(0, 2)
    .join("");
export type Row = Record<string, any>;
export interface Workspace {
  user: Row;
  customers: Row[];
  records: Row[];
  staff: Row[];
  settings: Row;
}
export async function api(path: string, body?: unknown) {
  const r = await fetch(
    "/api/" + path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  const text = await r.text();
  let d: any = {};
  try {
    d = text ? JSON.parse(text) : {};
  } catch {
    throw Object.assign(
      Error(r.ok ? "Invalid server response." : `Server error (${r.status}).`),
      { status: r.status },
    );
  }
  if (!r.ok)
    throw Object.assign(Error(d.error || "Request failed"), {
      status: r.status,
    });
  return d;
}
export function match(c: Row, p: Row, w: number[]) {
  const keys = ["budget", "location", "bhk", "type", "possession", "amenities"];
  const scores = keys.map((k, i) => {
    const a = c[k],
      b = p[i === 0 ? "price" : k];
    if (!a || !b) return -1;
    if (i === 0) return Number(b) <= Number(a) ? 1 : 0;
    if (i === 5) {
      const req = String(a)
        .toLowerCase()
        .split(",")
        .map((x) => x.trim());
      const has = String(b)
        .toLowerCase()
        .split(",")
        .map((x) => x.trim());
      return req.filter((x) => has.includes(x)).length / req.length;
    }
    return String(a).toLowerCase() === String(b).toLowerCase() ? 1 : 0;
  });
  return {
    score: Math.round(scores.reduce((n, v, i) => n + Math.max(0, v) * w[i], 0)),
    summary: keys
      .map(
        (k, i) =>
          k +
          " " +
          (scores[i] < 0
            ? "unknown"
            : scores[i] === 1
              ? "✓"
              : scores[i] === 0
                ? "×"
                : "partial"),
      )
      .join(" · "),
  };
}
