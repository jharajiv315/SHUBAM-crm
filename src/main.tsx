import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Building2,
  Building,
  PanelLeft,
  House,
  Users,
  Columns3,
  CalendarDays,
  CalendarCheck,
  Layers,
  MessagesSquare,
  MessageCircle,
  Send,
  FileText,
  Settings,
  ChartNoAxesColumn,
  PieChart,
  TrendingUp,
  Activity,
  RotateCcw,
  Clock,
  UserMinus,
  Bot,
  Bell,
  ShieldCheck,
  LogOut,
  Menu,
  Plus,
  ChevronRight,
  ChevronDown,
  Search,
  Download,
  Eye,
  EyeOff,
  Paperclip,
  X,
} from "lucide-react";
import {
  Workspace,
  Row,
  groups,
  slug,
  stages,
  api,
  money,
  date,
  when,
  initials,
  match,
} from "./model";
import { Editor, Edit } from "./Editor";
import "./style.css";
import { ImportCustomers } from "./Import";

const go = (s: string, id = "") => {
  location.hash = "/" + slug(s) + (id ? "/" + id : "");
};
const readRoute = () =>
  location.hash.split("?")[0].replace(/^#\/?/, "").split("/");

const iconMap: Record<string, any> = {
  Overview: House,
  "My workspace": House,
  "My profile": Users,
  Customers: Users,
  "Lead pipeline": Columns3,
  "Follow-ups": CalendarCheck,
  "Site visits": CalendarDays,
  "Property inventory": Building2,
  "Property matching": Layers,
  "Shared inbox": MessagesSquare,
  Campaigns: Send,
  Templates: FileText,
  "AI replies": Bot,
  "WhatsApp connection": MessageCircle,
  "Lead sources": PieChart,
  "Team performance": ChartNoAxesColumn,
  "Campaign analytics": TrendingUp,
  "Message usage": Activity,
  Reactivation: RotateCcw,
  "Response monitoring": Clock,
  "Lost leads": UserMinus,
  Employees: Users,
  "Company settings": Building,
  Permissions: ShieldCheck,
};

const brand = (
  <div className="brand">
    <span className="mark">S</span>
    <div>
      Subhak<small>REAL ESTATE</small>
    </div>
  </div>
);

function formatDuration(mins: number) {
  if (mins < 60) return mins + " min";
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hrs < 48) return rem ? `${hrs}h ${rem}m` : `${hrs}h`;
  const days = Math.floor(hrs / 24);
  const remH = hrs % 24;
  return remH ? `${days}d ${remH}h` : `${days}d`;
}

function Login({ reload }: { reload: () => Promise<void> }) {
  const [show, set] = useState(false),
    [err, error] = useState(""),
    [busy, wait] = useState(false);
  return (
    <main className="login">
      <div className="loginForm">
        {brand}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            error("");
            wait(true);
            try {
              await api(
                "login",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
              await reload();
            } catch (e: any) {
              error(e.message);
            } finally {
              wait(false);
            }
          }}
        >
          <small>WORKSPACE ACCESS</small>
          <h1>Welcome back.</h1>
          <p>Sign in to your real estate workspace.</p>
          <label>
            Work email
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label>
            Password
            <span className="password">
              <input
                name="password"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                aria-label={show ? "Hide password" : "Show password"}
                onClick={() => set(!show)}
              >
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </span>
          </label>
          {err && <p role="alert">{err}</p>}
          <button className="primary" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"} <ChevronRight size={16} />
          </button>
        </form>
        <small>SUBHAK REAL ESTATE · PRIVATE WORKSPACE</small>
      </div>
      <aside className="loginArt" aria-hidden="true">
        <div className="arch" />
        <div className="arch second" />
        <span>Subhak</span>
      </aside>
    </main>
  );
}

function Table({
  heads,
  rows,
  numeric = [],
  dense = false,
}: {
  heads: React.ReactNode[];
  rows: React.ReactNode[][];
  numeric?: number[];
  dense?: boolean;
}) {
  return (
    <div className="scroll">
      <table className={dense ? "dense" : undefined}>
        <thead>
          <tr>
            {heads.map((h, i) => (
              <th key={i} className={numeric.includes(i) ? "num" : undefined}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j} className={numeric.includes(j) ? "num" : undefined}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="empty">No records match this view.</p>}
    </div>
  );
}

const status = (s: string) => (
  <span
    className={
      "pill " +
      (["Hot", "Lost", "Overdue", "Cancelled", "Reserved", "Human"].includes(s)
        ? "warn"
        : [
              "Converted",
              "Interested",
              "Completed",
              "Available",
              "Active",
              "Recorded",
              "Approved",
              "Demo approved",
              "Simulated delivery",
              "Simulated connection",
              "Responded",
              "Assistant available",
              "High",
            ].includes(s)
          ? "green"
          : "")
    }
  >
    {s}
  </span>
);

function Trend({ customers, days }: { customers: Row[]; days: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const bins = Array.from({ length: 7 }, () => 0);
  for (const c of customers) {
    const n = Math.floor((Date.now() - Date.parse(c.created)) / 86400000);
    if (n >= 0 && n < days) bins[6 - Math.floor((7 * n) / days)]++;
  }
  const rawMax = Math.max(1, ...bins);
  const step = rawMax <= 3 ? 1 : Math.ceil(rawMax / 3);
  const tickCount = rawMax <= 3 ? rawMax : 3;
  const yMax = Math.max(1, step * tickCount);
  const ticks = Array.from({ length: tickCount + 1 }, (_, i) => i * step);
  const plotBottom = 156;
  const plotHeight = 122;
  const pts = bins.map((v, i) => [
    40 + i * 80,
    plotBottom - (plotHeight * v) / yMax,
  ]);
  const labels = bins.map((_, i) =>
    date(new Date(Date.now() - (((6 - i) * days) / 7) * 86400000).toISOString()),
  );

  return (
    <>
      <div className="legend">
        <i />
        <span>
          Enquiries received
          {hover !== null && (
            <strong>
              {" "}
              · {labels[hover]}: {bins[hover]}
            </strong>
          )}
        </span>
      </div>
      <div className="chart">
        <svg
          viewBox="0 0 550 194"
          role="img"
          aria-label={"Enquiries per interval: " + bins.join(", ")}
        >
          <defs>
            <linearGradient id="leadFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0c7c59" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#0c7c59" stopOpacity="0.01" />
            </linearGradient>
          </defs>
          {ticks.map((t) => {
            const y = plotBottom - (plotHeight * t) / yMax;
            return (
              <g key={t}>
                <text x="8" y={y + 3.5}>
                  {t}
                </text>
                <path
                  d={`M34 ${y}H528`}
                  stroke="#e7ece8"
                  strokeDasharray={t === 0 ? undefined : "3 4"}
                />
              </g>
            );
          })}
          <path
            d={`M${pts[0][0]} ${plotBottom} L${pts.map((p) => p.join(" ")).join(" L")} L${pts[pts.length - 1][0]} ${plotBottom}Z`}
            fill="url(#leadFill)"
          />
          <polyline
            points={pts.map((p) => p.join(",")).join(" ")}
            stroke="#0c6e4e"
            strokeWidth="2.4"
            strokeLinejoin="round"
            strokeLinecap="round"
            fill="none"
          />
          {pts.map(([x, y], i) => (
            <g
              key={i}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              <circle
                cx={x}
                cy={y}
                r={hover === i ? 5.5 : 4}
                fill="#0c6e4e"
                stroke="#ffffff"
                strokeWidth="1.5"
              >
                <title>
                  {labels[i]}: {bins[i]} enquiries
                </title>
              </circle>
              <text x={x} y="182" textAnchor="middle">
                {labels[i]}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </>
  );
}

function App() {
  const [narrow, setNarrow] = useState(
    () => matchMedia("(max-width:900px)").matches,
  );
  useEffect(() => {
    const media = matchMedia("(max-width:900px)");
    const update = () => setNarrow(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const [db, dbSet] = useState<Workspace | null>(null),
    [loading, load] = useState(true),
    [fatal, fail] = useState(""),
    [route, routeSet] = useState(readRoute),
    [nav, navSet] = useState(false),
    [edit, editSet] = useState<Edit | null>(null),
    [toast, tell] = useState("");

  async function refresh() {
    try {
      dbSet(await api("workspace"));
      fail("");
    } catch (e: any) {
      if (e.status === 401) dbSet(null);
      else {
        fail(e.message);
        throw e;
      }
    } finally {
      load(false);
    }
  }

  useEffect(() => {
    refresh().catch(() => {});
    const fn = () => {
      routeSet(readRoute());
      navSet(false);
      editSet(null);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
  }, []);

  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => tell(""), 4000);
      return () => clearTimeout(t);
    }
  }, [toast]);

  useEffect(() => {
    if (!nav || !narrow) return;
    const previous = document.activeElement as HTMLElement;
    const rail = document.querySelector<HTMLElement>(".rail");
    const links = Array.from(
      rail?.querySelectorAll<HTMLElement>("a,button") || [],
    );
    links[0]?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") navSet(false);
      if (e.key === "Tab" && links.length) {
        if (e.shiftKey && document.activeElement === links[0]) {
          e.preventDefault();
          links.at(-1)?.focus();
        } else if (!e.shiftKey && document.activeElement === links.at(-1)) {
          e.preventDefault();
          links[0].focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, [nav, narrow]);

  const admin = db?.user.role === "Admin";
  const blocked = admin
    ? ["My profile"]
    : [
        "Overview",
        "Employees",
        "Company settings",
        "Permissions",
        "AI replies",
        "WhatsApp connection",
        "Message usage",
        "Lead sources",
        "Campaign analytics",
        "Lost leads",
        "Response monitoring",
        "Reactivation",
      ];
  const page =
    route[0] === "customer"
      ? "Customer profile"
      : route[0] === "property"
        ? "Property detail"
        : route[0] === "campaign"
          ? "Campaign detail"
          : route[0] === "notifications"
            ? "Notifications"
            : route[0] === "imports"
              ? "Import history"
              : route[0] === "profile"
                ? "My profile"
                : groups
                    .flatMap((g) => g.slice(1))
                    .find((s) => slug(s) === route[0] && !blocked.includes(s)) ||
                  (admin ? "Overview" : "My workspace");

  const activeGroup =
    page === "Property detail"
      ? "Properties"
      : page === "Campaign detail"
        ? "Communication"
        : groups.find((g) => g.slice(1).includes(page))?.[0] || "Workspace";
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => ({
    [activeGroup]: true,
  }));

  useEffect(() => {
    setOpenGroups((prev) =>
      prev[activeGroup] ? prev : { ...prev, [activeGroup]: true },
    );
  }, [activeGroup]);

  useEffect(() => {
    const active = document.querySelector<HTMLElement>(".rail nav a.active");
    active?.scrollIntoView({ block: "nearest" });
  }, [page]);

  if (loading)
    return (
      <div className="loadingShell" role="status">
        <span className="mark">S</span>
        <p>Opening workspace…</p>
      </div>
    );
  if (fatal)
    return (
      <main className="emptyState">
        <p role="alert">{fatal}</p>
        <button className="primary" onClick={() => refresh().catch(() => {})}>
          Retry
        </button>
      </main>
    );
  if (!db) return <Login reload={refresh} />;

  const notifCount = (() => {
    const todayStr = new Date().toDateString();
    const overdueN = db.records.filter(
      (r) =>
        r.kind === "Follow-up" &&
        r.status === "Open" &&
        Date.parse(r.due) < Date.now(),
    ).length;
    const visitsTodayN = db.records.filter(
      (r) =>
        r.kind === "Visit" &&
        r.status === "Scheduled" &&
        new Date(r.due).toDateString() === todayStr,
    ).length;
    const draftsN = admin
      ? db.records.filter((r) => r.kind === "Campaign" && r.status === "Draft")
          .length
      : 0;
    return overdueN + visitsTodayN + draftsN;
  })();

  return (
    <div className="shell">
      <a
        className="skip"
        href="#content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("content")?.focus();
        }}
      >
        Skip navigation
      </a>
      {nav && (
        <button
          className="scrim"
          aria-label="Close menu"
          onClick={() => navSet(false)}
        />
      )}
      <aside inert={narrow && !nav} className={"rail " + (nav ? "open" : "")}>
        <div className="railHeader">
          {db.settings.logo ? (
            <div className="brand">
              <img src={db.settings.logo} width="36" height="36" alt="" />
              <div className="brandName">{db.settings.name}</div>
            </div>
          ) : (
            brand
          )}
          <button
            type="button"
            className="menu closeNav"
            aria-label="Close navigation"
            onClick={() => navSet(false)}
          >
            <X size={18} />
          </button>
        </div>
        <nav aria-label="Workspace navigation">
          {groups.map(([group, ...links]) => {
            const visible = links.filter((l) => !blocked.includes(l));
            if (!visible.length) return null;
            const isOpen = !!openGroups[group];
            const hasActive = visible.includes(page);
            return (
              <section
                key={group}
                className={"navGroup " + (isOpen ? "open" : "")}
              >
                <button
                  type="button"
                  className={
                    "navGroupBtn" + (hasActive && !isOpen ? " hasActive" : "")
                  }
                  aria-expanded={isOpen}
                  onClick={() =>
                    setOpenGroups((prev) => ({
                      ...prev,
                      [group]: !prev[group],
                    }))
                  }
                >
                  <span>{group}</span>
                  <ChevronDown size={14} className="navChevron" />
                </button>
                <div className="navGroupBody" inert={!isOpen}>
                  <div className="navGroupInner">
                    {visible.map((l) => {
                      const Icon =
                        iconMap[l] ||
                        (group === "Insights" ? ChartNoAxesColumn : Settings);
                      return (
                        <a
                          key={l}
                          href={"#/" + slug(l)}
                          aria-current={page === l ? "page" : undefined}
                          className={page === l ? "active" : ""}
                        >
                          <Icon size={16} />
                          {l}
                        </a>
                      );
                    })}
                  </div>
                </div>
              </section>
            );
          })}
        </nav>
        <div className="account">
          <b>{initials(db.user.name)}</b>
          <span>
            {db.user.name}
            <small>{db.user.role}</small>
          </span>
          <button
            aria-label="Sign out"
            onClick={async () => {
              try {
                await api("logout", {});
                dbSet(null);
                location.hash = "";
              } catch (e: any) {
                tell(e.message);
              }
            }}
          >
            <LogOut size={15} />
          </button>
        </div>
      </aside>
      <div className="main" inert={narrow && nav}>
        <header className="top">
          <button
            className="menu"
            aria-label="Open menu"
            onClick={() => navSet(true)}
          >
            <Menu size={19} />
          </button>
          <PanelLeft size={16} className="desktopIcon" />
          <span>Workspace</span>
          <ChevronRight size={13} />
          <strong>{page}</strong>
          <div className="topRightGroup">
            <a
              href="#/notifications"
              className="notifBell"
              aria-label={`Notifications (${notifCount})`}
              title="Notifications"
            >
              <Bell size={15} />
              {notifCount > 0 && <span>{notifCount}</span>}
            </a>
            <div className="topRight">
              <i /> Local demo
            </div>
          </div>
        </header>
        <main tabIndex={-1} id="content">
          <div key={page + route[1]} className="pageReveal">
            <Screen
              {...{ db, page, detail: route[1], editSet, refresh, tell }}
            />
          </div>
        </main>
      </div>
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
      {edit && (
        <Editor
          db={db}
          edit={edit}
          close={() => editSet(null)}
          saved={async () => {
            await refresh();
            tell("Changes saved");
          }}
        />
      )}
    </div>
  );
}

type Inputs = {
  db: Workspace;
  page: string;
  detail?: string;
  editSet: (e: Edit) => void;
  refresh: () => Promise<void>;
  tell: (t: string) => void;
};

function Screen({ db, page, detail, editSet, refresh, tell }: Inputs) {
  const A = db.user.role === "Admin",
    cs = db.customers,
    rs = db.records,
    of = (k: string) => rs.filter((r) => r.kind === k),
    props = of("Property").filter((p) => p.availability !== "Archived"),
    staff = (id: string) =>
      db.staff.find((s) => s.id === id)?.name || "Unassigned",
    customer = (id: string) => cs.find((c) => c.id === id),
    person = (c: Row) => (
      <a className="person" href={"#/customer/" + c.id}>
        <b>{initials(c.name)}</b>
        <span>{c.name}</span>
      </a>
    );

  const [advisor, setAdvisor] = useState(
    db.user.role === "Admin"
      ? db.staff.find((s) => s.role === "Employee")?.id
      : db.user.id,
  );
  const [facets, setFacets] = useState<Record<string, string>>({});
  const params = new URLSearchParams(location.hash.split("?")[1]);
  const [hidden, hide] = useState<string[]>([]),
    [bulk, choose] = useState<string[]>([]);
  const [importing, importSet] = useState(false);
  const [q, search] = useState(params.get("q") || ""),
    [filter, filterSet] = useState(params.get("filter") || "All"),
    [mode, modeSet] = useState(""),
    [idx, index] = useState(Math.max(0, Number(params.get("page")) || 0)),
    [pick, select] = useState(detail || cs[0]?.id || ""),
    [days, range] = useState(30),
    [message, msg] = useState(""),
    [attachment, attach] = useState<Row | null>(null),
    [answer, reply] = useState(""),
    [sort, order] = useState(false);

  useEffect(() => {
    if (!location.hash) return;
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (filter !== "All") p.set("filter", filter);
    if (idx) p.set("page", String(idx));
    history.replaceState(
      null,
      "",
      location.hash.split("?")[0] + (p.size ? "?" + p : ""),
    );
  }, [q, filter, idx]);

  const open = (kind: string, row?: Row, c?: string, initial?: Row) =>
    editSet({ kind, row, customer: c, initial });

  const btn = (
    label: string,
    fn: () => void,
    primary = false,
    extraClass = "",
  ) => (
    <button
      className={[primary ? "primary" : "", extraClass].filter(Boolean).join(" ")}
      onClick={fn}
    >
      {primary && <Plus size={15} />} {label}
    </button>
  );

  async function act(
    action: string,
    values: Row = {},
    id?: string,
    c?: string,
  ) {
    try {
      await api("action", { action, values, id, customer: c });
      await refresh();
      tell("Changes saved");
      return true;
    } catch (e: any) {
      tell(e.message);
      return false;
    }
  }

  const queryBar = (
    opts?: string[],
    placeholder = "Search records",
    extra?: React.ReactNode,
    filterLabel?: string,
  ) => (
    <div className="tools filterRow">
      <div className={filterLabel ? "facetField" : undefined}>
        {filterLabel && <span>Search</span>}
        <label className="search">
          <Search size={15} />
          <input
            aria-label={placeholder}
            placeholder={placeholder}
            value={q}
            onChange={(e) => {
              search(e.target.value);
              index(0);
            }}
          />
        </label>
      </div>
      {opts &&
        (filterLabel ? (
          <label className="facetField">
            <span>{filterLabel}</span>
            <select
              aria-label="Filter records"
              value={filter}
              onChange={(e) => {
                filterSet(e.target.value);
                index(0);
              }}
            >
              {["All", ...opts].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        ) : (
          <select
            aria-label="Filter records"
            value={filter}
            onChange={(e) => {
              filterSet(e.target.value);
              index(0);
            }}
          >
            {["All", ...opts].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        ))}
      {extra}
    </div>
  );

  const facet = (key: string, label: string, opts: any[]) => (
    <label className="facetField">
      <span>{label}</span>
      <select
        value={facets[key] || ""}
        onChange={(e) => setFacets({ ...facets, [key]: e.target.value })}
      >
        <option value="">All</option>
        {opts.map((o) => {
          const [id, name] = Array.isArray(o) ? o : [o, o];
          return (
            <option key={id} value={id}>
              {name}
            </option>
          );
        })}
      </select>
    </label>
  );

  const fits = (r: Row) =>
    Object.entries(facets).every(
      ([k, v]) =>
        !v ||
        (k === "maxPrice"
          ? Number(r.price) <= Number(v)
          : k === "employee"
            ? customer(r.customer)?.owner === v
            : String(r[k]) === v),
    );
  const found = (r: Row) =>
    [r.name, r.location, r.phone, r.body]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase());
  const rows = cs.filter(
    (c) => found(c) && fits(c) && (filter === "All" || c.stage === filter),
  );

  const leads = (list: Row[]) => (
    <Table
      heads={[
        "Customer",
        "Location",
        "Budget",
        "Assigned to",
        "Stage",
        "Next follow-up",
      ]}
      numeric={[2]}
      rows={list.map((c) => [
        person(c),
        c.location,
        money(c.budget),
        staff(c.owner),
        status(c.stage),
        date(
          of("Follow-up")
            .filter((f) => f.customer === c.id && f.status === "Open")
            .sort((a, b) => a.due.localeCompare(b.due))[0]?.due,
        ),
      ])}
    />
  );

  const overdue = of("Follow-up").filter(
      (f) => f.status === "Open" && Date.parse(f.due) < Date.now(),
    ),
    visits = of("Visit").filter((v) => v.status === "Scheduled"),
    mine = page === "My workspace" ? cs.filter((c) => c.owner === advisor) : cs;

  const chooser = (
    list: Row[],
    v: string,
    set: (s: string) => void,
    label: string,
    inline = false,
  ) => (
    <label className={inline ? "inlineField" : "constrainedField"}>
      <span>{label}</span>
      <select value={v} onChange={(e) => set(e.target.value)}>
        {list.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
    </label>
  );

  const section = (
    title: string,
    body: React.ReactNode,
    action?: React.ReactNode,
  ) => (
    <section className="section">
      <header>
        <h2>{title}</h2>
        {action && <div className="tools">{action}</div>}
      </header>
      {body}
    </section>
  );

  const metric = (pairs: any[][]) => (
    <div className="metrics">
      {pairs.map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  );

  const view = (names: string[], first = names[0]) => (
    <div className="tabs" role="group" aria-label="View mode">
      {names.map((s) => (
        <button
          aria-pressed={(mode || first) === s}
          key={s}
          onClick={() => {
            modeSet(s);
            index(0);
          }}
        >
          {s}
        </button>
      ))}
    </div>
  );

  const csv = async () => {
    if (!(await act("export"))) return;
    const enc = (s: any) =>
      '"' +
      String(s ?? "")
        .replace(/^[=+@-]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    const data = [
      ["Name", "Phone", "Location", "Budget", "Stage"],
      ...rows.map((c) => [c.name, c.phone, c.location, c.budget, c.stage]),
    ]
      .map((r) => r.map(enc).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(new Blob([data], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "subhak-leads.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  };

  let content: React.ReactNode,
    actions: React.ReactNode,
    subtitle = "",
    title = page;

  if (["Overview", "My workspace"].includes(page)) {
    const scoped = mine.filter(
        (c) => Date.parse(c.created) >= Date.now() - days * 86400000,
      ),
      scope = new Set(mine.map((c) => c.id));
    const att: any[][] = [
      ["Unassigned leads", mine.filter((c) => !c.owner).length, "Customers"],
      [
        "Overdue follow-ups",
        overdue.filter((f) => scope.has(f.customer)).length,
        "Follow-ups",
      ],
      [
        "Awaiting first contact",
        mine.filter(
          (c) =>
            !rs.some(
              (r) =>
                r.customer === c.id &&
                (r.kind === "Call" || r.direction === "Outbound"),
            ),
        ).length,
        "Response monitoring",
      ],
      [
        "Scheduled visits",
        visits.filter((v) => scope.has(v.customer)).length,
        "Site visits",
      ],
    ];
    subtitle = "Your sales activity and the leads that need attention.";
    actions = (
      <>
        {page === "My workspace" &&
          !A &&
          btn("Edit profile", () => go("My profile"))}
        {page === "My workspace" &&
          A &&
          chooser(
            db.staff.filter((s) => s.role === "Employee"),
            advisor,
            setAdvisor,
            "Employee",
            true,
          )}
        {A && (
          <button onClick={csv}>
            <Download size={15} />
            Export
          </button>
        )}
        {A && btn("Add lead", () => open("Customer"), true)}
      </>
    );
    content = (
      <>
        {metric([
          ["Total enquiries", scoped.length],
          [
            "Active leads",
            scoped.filter(
              (c) => !["Lost", "Converted", "Not Interested"].includes(c.stage),
            ).length,
          ],
          ["Scheduled visits", att[3][1]],
          [
            "Converted leads",
            scoped.filter((c) => c.stage === "Converted").length,
          ],
          [
            "Pending follow-ups",
            of("Follow-up").filter(
              (f) => scope.has(f.customer) && f.status === "Open",
            ).length,
          ],
        ])}
        <div className="split">
          {section(
            "Lead activity",
            <Trend customers={mine} days={days} />,
            <select
              aria-label="Activity period"
              value={days}
              onChange={(e) => range(+e.target.value)}
            >
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </select>,
          )}
          {section(
            "Needs attention",
            <div className="attention">
              {att.map(([k, v, to]) => (
                <a
                  key={k}
                  href={
                    "#/" +
                    slug(!A && to === "Response monitoring" ? "Customers" : to)
                  }
                >
                  <span>{k}</span>
                  <b>{v}</b>
                  <ChevronRight size={14} />
                </a>
              ))}
            </div>,
          )}
        </div>
        {page === "My workspace" &&
          section(
            "Next actions",
            <Table
              heads={["Due", "Customer", "Type", "Action"]}
              rows={rs
                .filter(
                  (r) =>
                    scope.has(r.customer) &&
                    ["Open", "Scheduled"].includes(r.status),
                )
                .sort((a, b) => a.due.localeCompare(b.due))
                .slice(0, 7)
                .map((r) => [
                  when(r.due),
                  customer(r.customer)?.name,
                  status(r.kind),
                  btn(
                    r.kind === "Visit" ? "Manage visit" : "Manage follow-up",
                    () => open(r.kind, r, r.customer),
                  ),
                ])}
            />,
          )}
        {section(
          "Recent leads",
          leads(mine.slice(0, 6)),
          btn("View customers", () => go("Customers")),
        )}
        {page === "Overview" &&
          section(
            "Employee performance",
            <Table
              heads={[
                "Employee",
                "Assigned leads",
                "Converted",
                "Open follow-ups",
              ]}
              numeric={[1, 2, 3]}
              rows={db.staff
                .filter((s) => s.role === "Employee")
                .map((s) => [
                  s.name,
                  cs.filter((c) => c.owner === s.id).length,
                  cs.filter((c) => c.owner === s.id && c.stage === "Converted")
                    .length,
                  of("Follow-up").filter(
                    (r) =>
                      r.status === "Open" &&
                      customer(r.customer)?.owner === s.id,
                  ).length,
                ])}
            />,
            btn("Full report", () => go("Team performance")),
          )}
        {section(
          "Lead sources",
          <Bars rows={Object.entries(countBy(scoped, "source"))} />,
        )}
      </>
    );
  } else if (page === "Customers") {
    subtitle = "Manage enquiries, preferences and lead ownership.";
    actions = (
      <>
        {A && btn("Import", () => importSet(true))}
        {A && btn("Add customer", () => open("Customer"), true)}
      </>
    );
    const sorted = sort
      ? [...rows].sort((a, b) => a.name.localeCompare(b.name))
      : rows;
    const pageRows = sorted.slice(idx * 12, idx * 12 + 12);
    const allSelected =
      pageRows.length > 0 && pageRows.every((c) => bulk.includes(c.id));
    const importBatches = of("Import");
    content = (
      <>
        <div className="toolbar">
          {mode === "Import history" ? (
            <small className="pagerCount">
              {importBatches.length} import batches recorded
            </small>
          ) : (
            queryBar(
              stages,
              "Search names, phones or locations",
              btn(sort ? "Sort by recent" : "Sort by name", () => order(!sort)),
            )
          )}
          <div className="tools">
            {view(["Customers", "Import history"])}
            {mode !== "Import history" && (
              <details className="columns">
                <summary>Columns</summary>
                <div className="columnTray">
                  {[
                    "Location",
                    "Budget",
                    "Assigned to",
                    "Stage",
                    "Phone",
                    "Requirement",
                    "Priority",
                  ].map((h) => (
                    <label key={h}>
                      <input
                        type="checkbox"
                        checked={!hidden.includes(h)}
                        onChange={() =>
                          hide(
                            hidden.includes(h)
                              ? hidden.filter((x) => x !== h)
                              : [...hidden, h],
                          )
                        }
                      />
                      {h}
                    </label>
                  ))}
                </div>
              </details>
            )}
            {A &&
              mode !== "Import history" &&
              bulk.length > 0 &&
              btn(
                "Archive selected (" + bulk.length + ")",
                async () => {
                  if (
                    confirm("Archive the selected customers?") &&
                    (await act("bulkArchive", { ids: bulk }))
                  ) {
                    choose([]);
                    index(0);
                  }
                },
                false,
                "dangerGhost",
              )}
          </div>
        </div>
        {mode === "Import history" ? (
          <Table
            heads={["File / Batch", "Imported", "Duplicates skipped", "Total rows", "Imported by", "When"]}
            numeric={[1, 2, 3]}
            rows={importBatches.map((b) => [
              b.name,
              b.inserted ?? 0,
              b.skipped ?? 0,
              b.total ?? 0,
              b.by || staff(b.author),
              when(b.created),
            ])}
          />
        ) : (
          <>
        <Table
          heads={[
            ...(A
              ? [
                  <input
                    key="selAll"
                    type="checkbox"
                    aria-label="Select all customers on this page"
                    checked={allSelected}
                    onChange={(e) => {
                      const pageIds = pageRows.map((c) => c.id);
                      choose(
                        e.target.checked
                          ? [...new Set([...bulk, ...pageIds])]
                          : bulk.filter((id) => !pageIds.includes(id)),
                      );
                    }}
                  />,
                ]
              : []),
            "Customer",
            ...[
              "Location",
              "Budget",
              "Assigned to",
              "Stage",
              "Phone",
              "Requirement",
              "Priority",
            ].filter((h) => !hidden.includes(h)),
          ]}
          rows={pageRows.map((c) => [
            ...(A
              ? [
                  <input
                    type="checkbox"
                    aria-label={"Select " + c.name}
                    checked={bulk.includes(c.id)}
                    onChange={() =>
                      choose(
                        bulk.includes(c.id)
                          ? bulk.filter((id) => id !== c.id)
                          : [...bulk, c.id],
                      )
                    }
                  />,
                ]
              : []),
            person(c),
            ...Object.entries({
              Location: c.location,
              Budget: money(c.budget),
              "Assigned to": staff(c.owner),
              Stage: status(c.stage),
              Phone: c.phone,
              Requirement: c.bhk + " BHK",
              Priority: status(c.priority),
            })
              .filter(([k]) => !hidden.includes(k))
              .map(([, v]) => v),
          ])}
        />
        <div className="pager">
          <small className="pagerCount">{rows.length} customers</small>
          <div className="tools">
            <button disabled={!idx} onClick={() => index(idx - 1)}>
              Previous
            </button>
            <span>
              Page {idx + 1} of {Math.max(1, Math.ceil(rows.length / 12))}
            </span>
            <button
              disabled={(idx + 1) * 12 >= rows.length}
              onClick={() => index(idx + 1)}
            >
              Next
            </button>
          </div>
        </div>
          </>
        )}
      </>
    );
  } else if (page === "Customer profile") {
    const c = customer(detail || "");
    if (!c) content = <p className="emptyState">Customer unavailable.</p>;
    else {
      title = c.name;
      subtitle = c.location + " · " + c.phone;
      actions = btn("Edit customer", () => open("Customer", c));
      content = (
        <>
          {metric([
            ["Budget", money(c.budget)],
            ["Requirement", c.bhk + " BHK"],
            ["Priority", c.priority],
            ["Stage", c.stage],
          ])}
          {section(
            "Customer details",
            <>
              <dl className="dlGrid">
                {Object.entries({
                  "Assigned to": staff(c.owner),
                  "Lead source": c.source,
                  Intent: c.intent,
                  "Marketing consent": c.consent ? (
                    status("Recorded")
                  ) : (
                    status("Excluded")
                  ),
                  "Last interaction": when(
                    rs.find((r) => r.customer === c.id)?.created,
                  ),
                  "Next follow-up": when(
                    of("Follow-up")
                      .filter((r) => r.customer === c.id && r.status === "Open")
                      .sort((a, b) => a.due.localeCompare(b.due))[0]?.due,
                  ),
                }).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="tools sectionActions">
                {["Note", "Call", "Follow-up", "Visit", "Message"].map((k) => (
                  <React.Fragment key={k}>
                    {btn(
                      k === "Call" ? "Log call" : "Add " + k.toLowerCase(),
                      () => open(k, undefined, c.id),
                    )}
                  </React.Fragment>
                ))}
                {btn("Match properties", () => go("Property matching", c.id))}
                {A &&
                  btn(
                    "Archive",
                    async () => {
                      if (
                        confirm("Archive " + c.name + "?") &&
                        (await act("archive", {}, undefined, c.id))
                      )
                        go("Customers");
                    },
                    false,
                    "dangerGhost",
                  )}
              </div>
            </>,
          )}
          {section(
            "Activity timeline",
            <Timeline rows={rs.filter((r) => r.customer === c.id)} />,
          )}
        </>
      );
    }
  } else if (page === "Lead pipeline") {
    subtitle = "Track each enquiry from first contact to conversion.";
    content = (
      <>
        <div className="toolbar">
          <div className="tools facets">
            {queryBar(stages, "Search records", undefined, "Stage")}
            {facet(
              "owner",
              "Employee",
              db.staff
                .filter((s) => s.role === "Employee")
                .map((s) => [s.id, s.name]),
            )}
            {facet("location", "Location", [
              ...new Set(cs.map((c) => c.location)),
            ])}
            {facet("priority", "Priority", ["Normal", "High", "Hot"])}
          </div>
          {view(["Board", "Table"])}
        </div>
        {mode === "Table" ? (
          leads(rows)
        ) : (
          <div className="board">
            {stages.map((s) => {
              const stageRows = rows.filter((c) => c.stage === s);
              return (
                <section
                  key={s}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    const c = customer(e.dataTransfer.getData("text/plain"));
                    if (c) {
                      if (s === "Lost")
                        open("Customer", c, undefined, { stage: s });
                      else act("customer", { stage: s }, undefined, c.id);
                    }
                  }}
                >
                  <h3>
                    <span>{s}</span>
                    <small>{stageRows.length}</small>
                  </h3>
                  {stageRows.map((c) => (
                    <article
                      draggable
                      onDragStart={(e) =>
                        e.dataTransfer.setData("text/plain", c.id)
                      }
                      key={c.id}
                    >
                      {person(c)}
                      <p className="cardMeta">
                        {money(c.budget)} · {c.location}
                      </p>
                      <div className="cardFoot">
                        {status(c.priority)}
                        <button
                          className="ghostBtn"
                          onClick={() => open("Customer", c)}
                        >
                          Change stage
                        </button>
                      </div>
                    </article>
                  ))}
                  {!stageRows.length && (
                    <p className="boardEmpty">No leads in {s}</p>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </>
    );
  } else if (page === "Property inventory") {
    actions = A && btn("Add property", () => open("Property"), true);
    const visibleProps = props.filter(
      (p) =>
        fits(p) && found(p) && (filter === "All" || p.location === filter),
    );
    const selectedProp = props.find((p) => p.id === pick);
    content = (
      <>
        <div className="toolbar">
          <div className="tools facets">
            {queryBar(
              [...new Set(props.map((p) => p.location))],
              "Search properties",
              undefined,
              "Location",
            )}
            {facet("bhk", "Bedrooms", [1, 2, 3, 4])}
            {facet("availability", "Availability", [
              "Available",
              "Reserved",
              "Sold",
            ])}
            {facet("possession", "Possession", ["Ready", "Under construction"])}
            {facet("type", "Property type", [
              "Apartment",
              "Villa",
              "Plot",
              "Office",
            ])}
            {facet("maxPrice", "Maximum price", [
              [5000000, "₹50 L"],
              [10000000, "₹1 Cr"],
              [20000000, "₹2 Cr"],
            ])}
          </div>
          {view(["Grid", "Table"])}
        </div>
        {mode === "Table" ? (
          <Table
            heads={["Property", "Location", "Type", "Price", "Availability", "Details"]}
            numeric={[3]}
            rows={visibleProps.map((p) => [
              <a className="person" href={"#/property/" + p.id}>
                <span>{p.name}</span>
              </a>,
              p.location,
              p.type,
              money(p.price),
              status(p.availability),
              btn("Details", () => {
                select(p.id);
                requestAnimationFrame(() =>
                  document
                    .querySelector(".propertyDetail")
                    ?.scrollIntoView({ block: "center" }),
                );
              }),
            ])}
          />
        ) : visibleProps.length ? (
          <div className="inventory">
            {visibleProps.map((p) => (
              <button
                key={p.id}
                className={pick === p.id ? "selectedCard" : undefined}
                aria-pressed={pick === p.id}
                onClick={() => {
                  select(p.id);
                  requestAnimationFrame(() =>
                    document
                      .querySelector(".propertyDetail")
                      ?.scrollIntoView({ block: "center" }),
                  );
                }}
              >
                <div className="cardMedia">
                  <img
                    loading="lazy"
                    alt="Illustrative residential architecture"
                    src={
                      "/images/" +
                      [
                        "photo-1600585154340-be6161a56a0c",
                        "photo-1600607687939-ce8a6c25118c",
                        "photo-1600566753086-00f18fb6b3ea",
                        "photo-1600047509782-20d39509f26d",
                      ][props.indexOf(p) % 4] +
                      ".jpg"
                    }
                  />
                </div>
                <div className="cardBody">
                  <div className="cardTop">
                    <small>{p.location}</small>
                    {status(p.availability)}
                  </div>
                  <h3>{p.name}</h3>
                  <span>
                    {p.bhk} BHK · {p.type} · {money(p.price)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <p className="empty">No properties match these filters.</p>
        )}
        {selectedProp &&
          section(
            selectedProp.name,
            <PropertyDetail row={selectedProp} />,
            <>
              <a className="profileLink" href={"#/property/" + selectedProp.id}>
                Full details ↗
              </a>
              {A && btn("Edit property", () => open("Property", selectedProp))}
              {A &&
                btn(
                  "Archive",
                  async () => {
                    if (confirm("Archive this property?"))
                      await act("retireProperty", {}, pick);
                  },
                  false,
                  "dangerGhost",
                )}
            </>,
          )}
      </>
    );
  } else if (page === "Property matching") {
    const reverse = mode === "Property to customers",
      list = reverse ? props : cs,
      chosen = list.find((x) => x.id === pick) || list[0];
    const results = chosen
      ? (reverse ? cs : props.filter((p) => p.availability === "Available"))
          .map((x) => ({
            x,
            ...match(
              reverse ? x : chosen,
              reverse ? chosen : x,
              db.settings.weights,
            ),
          }))
          .sort((a, b) => b.score - a.score)
      : [];
    actions =
      A &&
      btn("Edit weights", () =>
        open(
          "Matching weights",
          undefined,
          undefined,
          Object.fromEntries(
            [
              "Budget",
              "Location",
              "BHK",
              "Property type",
              "Possession",
              "Amenities",
            ].map((k, i) => [k, db.settings.weights[i]]),
          ),
        ),
      );
    content = (
      <>
        <div className="toolbar">
          {view(["Customer to properties", "Property to customers"])}
          {chooser(
            list,
            chosen?.id || "",
            select,
            reverse ? "Property" : "Customer",
            true,
          )}
        </div>
        <Table
          heads={["Match", "Name", "Location", "Matching factors"]}
          rows={results.map((r) => [
            <span
              className={
                "pill " + (r.score >= 75 ? "green" : r.score >= 50 ? "warn" : "")
              }
            >
              {r.score}%
            </span>,
            reverse ? person(r.x) : r.x.name,
            r.x.location,
            <div className="factorChips">
              {r.summary.split(" · ").map((part) => {
                const ok = part.endsWith("✓");
                const miss = part.endsWith("×");
                return (
                  <span
                    key={part}
                    className={
                      "factorChip " + (ok ? "ok" : miss ? "miss" : "partial")
                    }
                  >
                    {part}
                  </span>
                );
              })}
            </div>,
          ])}
        />
      </>
    );
  } else if (["Follow-ups", "Site visits"].includes(page)) {
    const visit = page === "Site visits",
      k = visit ? "Visit" : "Follow-up",
      bucket = (r: Row) =>
        r.status === "Completed" || r.status === "Cancelled"
          ? r.status
          : new Date(r.due).toDateString() === new Date().toDateString()
            ? "Today"
            : Date.parse(r.due) < Date.now()
              ? "Overdue"
              : "Upcoming";
    actions = btn(visit ? "Book visit" : "Add follow-up", () => open(k), true);
    const list = of(k)
      .filter(fits)
      .filter((r) => filter === "All" || bucket(r) === filter)
      .filter((r) =>
        found({ ...r, name: r.name + " " + customer(r.customer)?.name }),
      )
      .sort((a, b) => a.due.localeCompare(b.due));
    content = (
      <>
        {!visit && db.settings.reminders !== false && overdue.length > 0 && (
          <div className="reminder">
            <span>{overdue.length} overdue follow-ups require attention.</span>
            {btn("Review overdue", () => filterSet("Overdue"))}
          </div>
        )}
        <div className="toolbar">
          <div className="tools facets">
            {queryBar(
              [
                "Today",
                "Upcoming",
                "Overdue",
                "Completed",
                ...(visit ? ["Cancelled"] : []),
              ],
              "Search tasks or customers",
              undefined,
              "Status",
            )}
            {A &&
              facet(
                "employee",
                "Assigned employee",
                db.staff
                  .filter((s) => s.role === "Employee")
                  .map((s) => [s.id, s.name]),
              )}
            {facet(
              "customer",
              "Customer",
              cs.map((c) => [c.id, c.name]),
            )}
          </div>
          {visit && view(["Agenda", "Week", "Month"])}
        </div>
        {visit && ["Week", "Month"].includes(mode) && (
          <Calendar
            rows={list}
            weekly={mode === "Week"}
            customerName={(id) => customer(id)?.name || "Customer"}
            edit={(r) => open(k, r, r.customer)}
          />
        )}
        <Table
          heads={[
            "When",
            "Customer",
            visit ? "Property" : "Follow-up",
            "Status",
            "Action",
          ]}
          rows={list.map((r) => [
            when(r.due),
            customer(r.customer)?.name,
            visit ? props.find((p) => p.id === r.property)?.name : r.name,
            status(bucket(r)),
            btn("Manage", () => open(k, r, r.customer)),
          ])}
        />
      </>
    );
  } else if (page === "Shared inbox") {
    const c = customer(pick),
      messages = of("Message")
        .filter((r) => r.customer === pick)
        .reverse();
    subtitle = "Simulated conversations on the shared company number.";
    content = (
      <div className="inbox">
        <div className="inboxList">
          {queryBar(undefined, "Find customer")}
          {cs.filter(found).map((item) => (
            <button
              className={pick === item.id ? "selected" : ""}
              key={item.id}
              onClick={() => {
                select(item.id);
                msg("");
                attach(null);
              }}
            >
              <strong>{item.name}</strong>
              <small>
                {of("Message").find((r) => r.customer === item.id)?.name ||
                  item.location}
              </small>
            </button>
          ))}
        </div>
        <section className="inboxThread">
          {c ? (
            <>
              <header className="threadHead">
                <div>
                  <h2>{c.name}</h2>
                  <small>
                    {c.location} · {c.phone}
                  </small>
                </div>
                <a className="profileLink" href={"#/customer/" + c.id}>
                  Customer profile ↗
                </a>
              </header>
              <div className="history">
                {messages.map((m) => (
                  <p
                    key={m.id}
                    className={m.direction === "Outbound" ? "out" : ""}
                  >
                    {m.name}
                    {m.attachment && (
                      <a
                        download={m.attachment.name}
                        href={m.attachment.data || "/api/attachment/" + m.id}
                      >
                        Download {m.attachment.name}
                      </a>
                    )}
                    <small>
                      {when(m.created)} · {m.direction}
                    </small>
                  </p>
                ))}
                {!messages.length && (
                  <p className="empty">No messages recorded yet.</p>
                )}
              </div>
              <form
                className="composer"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (
                    await act(
                      "Message",
                      { name: message || attachment?.name, attachment },
                      undefined,
                      pick,
                    )
                  ) {
                    msg("");
                    attach(null);
                  }
                }}
              >
                <label>
                  Demo message
                  <textarea
                    placeholder="Write a local reply…"
                    value={message}
                    required={!attachment}
                    onChange={(e) => msg(e.target.value)}
                  />
                </label>
                <div className="tools composerBar">
                  <select
                    aria-label="Insert template"
                    value=""
                    onChange={(e) =>
                      msg(
                        of("Template")
                          .find((t) => t.id === e.target.value)
                          ?.body.replaceAll("{{name}}", c.name) || "",
                      )
                    }
                  >
                    <option value="">Insert template</option>
                    {of("Template").map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <label className="filePick compact">
                    <Paperclip size={14} />
                    <span>{attachment ? attachment.name : "Attach file"}</span>
                    <input
                      type="file"
                      aria-label="Attach file"
                      className="srOnlyInput"
                      accept="image/jpeg,image/png,application/pdf"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        attach(null);
                        if (!f) return;
                        if (f.size > 1000000) {
                          tell("Choose a file under 1 MB.");
                          return;
                        }
                        const reader = new FileReader();
                        reader.onload = () =>
                          attach({
                            name: f.name,
                            type: f.type,
                            data: reader.result,
                          });
                        reader.onerror = () => tell("Unable to read that file.");
                        reader.readAsDataURL(f);
                      }}
                    />
                  </label>
                  {attachment && (
                    <button
                      type="button"
                      className="ghostBtn"
                      aria-label="Remove attachment"
                      onClick={() => attach(null)}
                    >
                      <X size={14} />
                    </button>
                  )}
                  <button className="primary sendBtn">Send locally</button>
                </div>
              </form>
            </>
          ) : (
            <p className="empty">Choose a customer to inspect messages.</p>
          )}
        </section>
        {c && (
          <aside className="context">
            <small>CUSTOMER DETAILS</small>
            <h3>{c.name}</h3>
            <dl>
              {Object.entries({
                Location: c.location,
                Budget: money(c.budget),
                Requirement: c.bhk + " BHK",
                Employee: staff(c.owner),
                Stage: status(c.stage),
                Handling: status(c.human ? "Human" : "Assistant available"),
              }).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            {btn(c.human ? "Resume assistant" : "Take over", () =>
              act("handover", { human: !c.human }, undefined, c.id),
            )}
          </aside>
        )}
      </div>
    );
  } else if (page === "Campaigns") {
    subtitle = "Prepare audiences and approve simulated deliveries.";
    actions =
      (A || db.settings.employeeDrafts) &&
      btn("Create draft", () => open("Campaign"), true);
    const campaignActionLabel: Record<string, string> = {
      Approved: "Approve",
      Schedule: "Schedule",
      "Simulated delivery": "Simulate delivery",
      Paused: "Pause",
      Cancelled: "Cancel",
    };
    content = (
      <>
        {queryBar()}
        <Table
          heads={["Campaign", "Audience", "Status", "Actions"]}
          numeric={[1]}
          rows={of("Campaign")
            .filter(found)
            .map((r) => [
              <a className="person" href={"#/campaign/" + r.id}>
                <span>{r.name}</span>
              </a>,
              r.recipients.length,
              <>
                {status(r.status)}
                {r.status === "Scheduled" && (
                  <small> {when(r.scheduled)}</small>
                )}
              </>,
              <div className="tools nowrap">
                {r.status === "Draft" && btn("Edit", () => open("Campaign", r))}
                {A &&
                  (r.status === "Draft"
                    ? ["Approved", "Cancelled"]
                    : r.status === "Approved"
                      ? [
                          "Schedule",
                          "Simulated delivery",
                          "Paused",
                          "Cancelled",
                        ]
                      : r.status === "Scheduled"
                        ? ["Simulated delivery", "Paused", "Cancelled"]
                        : r.status === "Paused"
                          ? ["Approved", "Cancelled"]
                          : []
                  ).map((s) => (
                    <button
                      key={s}
                      className={s === "Cancelled" ? "dangerGhost" : undefined}
                      onClick={() =>
                        s === "Schedule"
                          ? open("Schedule campaign", r)
                          : act("campaignStatus", { status: s }, r.id)
                      }
                    >
                      {campaignActionLabel[s] || s}
                    </button>
                  ))}
              </div>,
            ])}
        />
      </>
    );
  } else if (page === "Templates") {
    subtitle = "Local WhatsApp demonstration templates.";
    actions = A && btn("New template", () => open("Template"), true);
    content = (
      <>
        {queryBar()}
        <Table
          heads={["Template", "Preview", "Language", "Approval", "Action"]}
          rows={of("Template")
            .filter(found)
            .map((r) => [
              r.name,
              <span className="wrapCell">
                {[r.header, r.body, r.footer].filter(Boolean).join(" · ")}
              </span>,
              r.language,
              status(r.status),
              A && btn("Edit", () => open("Template", r)),
            ])}
        />
      </>
    );
  } else if (page === "Employees") {
    actions = btn("Add employee", () => open("Employee"), true);
    content = (
      <>
        {queryBar()}
        <Table
          heads={["Employee", "Email", "Assigned leads", "Account", "Action"]}
          numeric={[2]}
          rows={db.staff
            .filter((r) => r.role === "Employee" && found(r))
            .map((r) => [
              <span className="person">
                <b>{initials(r.name)}</b>
                <span>{r.name}</span>
              </span>,
              r.email,
              cs.filter((c) => c.owner === r.id).length,
              status(r.active ? "Active" : "Inactive"),
              btn("Edit", () => open("Employee", r)),
            ])}
        />
      </>
    );
  } else if (
    [
      "Company settings",
      "Permissions",
      "AI replies",
      "WhatsApp connection",
    ].includes(page)
  ) {
    const s = db.settings;
    actions = btn("Edit settings", () => open(page, undefined, undefined, s));
    const formattedSources = (
      s.sources || "Website,Referral,Walk-in,WhatsApp,Employee,Other"
    )
      .split(",")
      .map((x: string) => x.trim())
      .filter(Boolean)
      .join(", ");
    const items: Record<string, any> =
      page === "Company settings"
        ? {
            "Company name": s.name,
            "Business address": s.address || "Unset",
            "Lead sources": formattedSources,
            "In-app reminders": s.reminders === false ? "Off" : "On",
            "Contact email": s.contact || "Unset",
            "Time zone": s.timezone,
            Currency: s.currency,
            "Daily campaign cap": s.cap,
            "Usage warning": s.warning,
          }
        : page === "Permissions"
          ? {
              "Lead assignment": "Manual · administrators",
              "Round-robin automation":
                "Inactive in Phase 1 (manual assignment active)",
              "Employee visibility": "Assigned customers only",
              "Employee campaign drafts": s.employeeDrafts
                ? "Enabled"
                : "Disabled",
              "First response SLA": s.sla + " minutes",
              "Campaign approval": "Administrator required",
            }
          : page === "AI replies"
            ? {
                "Simulated assistant": status(s.ai ? "Active" : "Paused"),
                Greeting: s.greeting,
                ...(s.collect ? { "Information to collect": s.collect } : {}),
                ...(s.escalation ? { "Escalation notes": s.escalation } : {}),
              }
            : {
                Connection: status(
                  s.connected ? "Simulated connection" : "Disconnected",
                ),
                Provider: "Local simulation",
                Verification: "Unverified",
                "Business account": s.name,
                "Company number": "Unconnected",
                "Messaging quality": "Unavailable in simulation",
                "Messaging tier": "Unavailable in simulation",
                "Last local synchronization": when(s.lastSync),
                "External delivery": "Disabled",
              };

    const configSection = section(
      "Configuration",
      <dl>
        {Object.entries(items).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>,
      page === "WhatsApp connection" && s.connected
        ? btn("Synchronize local templates", () => act("syncTemplates"))
        : undefined,
    );

    content = (
      <>
        {page === "Company settings" && (
          <div className="splitEqual">
            {configSection}
            {section(
              "My profile",
              <dl>
                <div>
                  <dt>Work email</dt>
                  <dd>{db.user.email}</dd>
                </div>
                <div>
                  <dt>Name</dt>
                  <dd>{db.user.name}</dd>
                </div>
                <div>
                  <dt>Role</dt>
                  <dd>{db.user.role}</dd>
                </div>
              </dl>,
              btn("Edit profile", () =>
                open("Profile", undefined, undefined, { name: db.user.name }),
              ),
            )}
          </div>
        )}
        {page === "WhatsApp connection" && configSection}
        {page === "Permissions" && (
          <div className="splitEqual">
            {configSection}
            {section("Audit history", <Timeline rows={of("Audit")} />)}
          </div>
        )}
        {page === "AI replies" && (
          <>
            <div className="splitEqual">
              {configSection}
              {section(
                "Simulation playground",
                <div className="playgroundBody">
                  {chooser(cs, pick, select, "Customer")}
                  {pick && (
                    <p className="summary">
                      {customer(pick)?.name} is looking for a{" "}
                      {customer(pick)?.bhk} BHK in {customer(pick)?.location}.
                      Budget {money(customer(pick)?.budget || 0)}.
                    </p>
                  )}
                  <div className="tools">
                    {btn("Preview reply", async () => {
                      const c = customer(pick);
                      if (
                        s.ai &&
                        c &&
                        !c.human &&
                        !(await act("previewAI", {}, undefined, c.id))
                      )
                        return;
                      reply(
                        c?.human
                          ? "Human handling is active for this customer."
                          : s.ai && c
                            ? s.greeting +
                              " I can help with " +
                              c.bhk +
                              " BHK homes in " +
                              c.location +
                              "."
                            : "Assistant paused or customer unavailable.",
                      );
                    })}
                  </div>
                  {answer && <p className="replyBox">{answer}</p>}
                </div>,
              )}
            </div>
            {section("Preview history", <Timeline rows={of("AI preview")} />)}
          </>
        )}
      </>
    );
  } else if (page === "Lead sources" || page === "Lost leads") {
    const lost = page === "Lost leads",
      subset = cs.filter(
        (c) =>
          (!lost || c.stage === "Lost") &&
          Date.parse(c.created) >= Date.now() - days * 86400000,
      );
    actions = (
      <select
        aria-label="Reporting period"
        value={days}
        onChange={(e) => range(+e.target.value)}
      >
        {[7, 30, 90, 365].map((n) => (
          <option key={n} value={n}>
            Last {n} days
          </option>
        ))}
      </select>
    );
    content = (
      <>
        {section(
          lost ? "Reasons for loss" : "Enquiries by source",
          <Bars
            rows={Object.entries(
              countBy(subset, lost ? "lossReason" : "source"),
            )}
          />,
        )}
        {lost &&
          section(
            "Loss distribution",
            <Table
              heads={["Location", "Lost leads", "Employees"]}
              numeric={[1]}
              rows={Object.entries(countBy(subset, "location")).map(
                ([k, v]) => [
                  k,
                  v,
                  [
                    ...new Set(
                      subset
                        .filter((c) => c.location === k)
                        .map((c) => staff(c.owner)),
                    ),
                  ].join(", "),
                ],
              )}
            />,
          )}
        {!lost &&
          section(
            "Source conversion",
            <Table
              heads={[
                "Source",
                "Enquiries",
                "Hot leads",
                "Conversions",
                "Conversion rate",
              ]}
              numeric={[1, 2, 3, 4]}
              rows={Object.entries(countBy(subset, "source")).map(([k, v]) => {
                const list = subset.filter((c) => c.source === k);
                const converted = list.filter(
                  (c) => c.stage === "Converted",
                ).length;
                return [
                  k,
                  v,
                  list.filter((c) => c.priority === "Hot").length,
                  converted,
                  Math.round((converted / v) * 100) + "%",
                ];
              })}
            />,
          )}
        {section("Customer records", leads(subset))}
      </>
    );
  } else if (page === "Team performance") {
    const team = db.staff
      .filter((s) => s.role === "Employee")
      .sort((a, b) =>
        sort
          ? cs.filter((c) => c.owner === b.id).length -
            cs.filter((c) => c.owner === a.id).length
          : a.name.localeCompare(b.name),
      );
    actions = btn(sort ? "Sort by name" : "Sort by assigned leads", () =>
      order(!sort),
    );
    content = (
      <Table
        dense
        numeric={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]}
        heads={[
          "Employee",
          "Assigned",
          "Calls",
          "Follow-ups done",
          "Visits",
          "Converted",
          "Lost",
          "Contacted",
          "Missed",
          "Visits done",
          "Negotiation",
          "Avg response",
        ]}
        rows={team.map((s) => {
          const owned = cs.filter((c) => c.owner === s.id);
          return [
            s.name,
            owned.length,
            of("Call").filter((r) => r.author === s.id).length,
            of("Follow-up").filter(
              (r) =>
                r.status === "Completed" &&
                owned.some((c) => c.id === r.customer),
            ).length,
            of("Visit").filter((r) => owned.some((c) => c.id === r.customer))
              .length,
            owned.filter((c) => c.stage === "Converted").length,
            owned.filter((c) => c.stage === "Lost").length,
            owned.filter((c) =>
              rs.some(
                (r) =>
                  r.customer === c.id &&
                  (r.kind === "Call" || r.direction === "Outbound"),
              ),
            ).length,
            overdue.filter((r) => customer(r.customer)?.owner === s.id).length,
            of("Visit").filter(
              (r) =>
                r.status === "Completed" &&
                customer(r.customer)?.owner === s.id,
            ).length,
            owned.filter((c) => c.stage === "Negotiation").length,
            averageResponse(owned, rs),
          ];
        })}
      />
    );
  } else if (page === "Campaign analytics") {
    const cutoff = Date.now() - days * 86400000,
      campaigns = of("Campaign").filter((r) => Date.parse(r.created) >= cutoff),
      total = campaigns.reduce((n, r) => n + (r.delivered || 0), 0),
      excluded = campaigns.reduce((n, r) => n + (r.excluded || 0), 0),
      avgAudience = campaigns.length
        ? Math.round(
            campaigns.reduce((n, r) => n + r.recipients.length, 0) /
              campaigns.length,
          )
        : 0;
    actions = (
      <select
        aria-label="Reporting period"
        value={days}
        onChange={(e) => range(+e.target.value)}
      >
        {[7, 30, 90, 365].map((n) => (
          <option value={n} key={n}>
            Last {n} days
          </option>
        ))}
      </select>
    );
    subtitle =
      "Outreach reach, consent eligibility, and micro-market distribution across campaigns.";
    content = (
      <>
        {metric([
          ["Campaigns", campaigns.length],
          ["Delivered (demo)", total],
          ["Excluded (no consent)", excluded],
          ["Avg. audience", avgAudience],
        ])}
        {section(
          "Campaign performance",
          <Table
            heads={[
              "Campaign",
              "Template",
              "Status",
              "Eligible",
              "Excluded",
              "Delivered (demo)",
              "Date",
            ]}
            numeric={[3, 4, 5]}
            rows={campaigns.map((r) => [
              <a className="person" href={"#/campaign/" + r.id}>
                <span>{r.name}</span>
              </a>,
              of("Template").find((t) => t.id === r.template)?.name || "—",
              status(r.status),
              r.recipients.length,
              r.excluded || 0,
              r.delivered || 0,
              date(r.created),
            ])}
          />,
        )}
        <div className="splitEqual">
          {section(
            "Delivered audience by location",
            <Bars
              rows={Object.entries(
                countBy(
                  campaigns
                    .filter((r) => r.delivered)
                    .flatMap((r) =>
                      r.recipients
                        .map((id: string) => customer(id))
                        .filter(Boolean),
                    ),
                  "location",
                ),
              )}
            />,
          )}
          {section(
            "Campaigns by status",
            <Bars rows={Object.entries(countBy(campaigns, "status"))} />,
          )}
        </div>
      </>
    );
  } else if (page === "Message usage") {
    const cutoff = Date.now() - days * 86400000,
      campaigns = of("Campaign").filter((r) => Date.parse(r.created) >= cutoff),
      msgs = of("Message").filter((r) => Date.parse(r.created) >= cutoff),
      outboundMsgs = msgs.filter((r) => r.direction === "Outbound").length,
      inboundMsgs = msgs.filter((r) => r.direction === "Inbound").length,
      aiPreviews = of("AI preview").filter(
        (r) => Date.parse(r.created) >= cutoff,
      ).length,
      day = new Date().toLocaleDateString("en-CA", {
        timeZone: "Asia/Kolkata",
      }),
      used = of("Campaign")
        .filter((r) => r.day === day)
        .reduce((n, r) => n + (r.delivered || 0), 0),
      broadcastTotal = campaigns.reduce((n, r) => n + (r.delivered || 0), 0),
      quotaPct = Math.min(100, Math.round((used / db.settings.cap) * 100));
    actions = (
      <select
        aria-label="Reporting period"
        value={days}
        onChange={(e) => range(+e.target.value)}
      >
        {[7, 30, 90, 365].map((n) => (
          <option value={n} key={n}>
            Last {n} days
          </option>
        ))}
      </select>
    );
    subtitle =
      "Daily quota consumption, 1-to-1 vs broadcast volume, and cost governance (local simulation).";
    content = (
      <>
        {used >= db.settings.warning && (
          <p role="alert" className="alertBanner">
            Daily campaign usage has reached {used} of {db.settings.cap}{" "}
            deliveries.
          </p>
        )}
        {metric([
          ["Today's broadcast usage", `${used} / ${db.settings.cap}`],
          ["Remaining daily quota", Math.max(0, db.settings.cap - used)],
          ["1-to-1 messages", msgs.length],
          ["AI previews", aiPreviews],
        ])}
        {section(
          "Daily broadcast quota",
          <div className="bars">
            <div className="barRow">
              <span>Today ({quotaPct}%)</span>
              <div className="barTrack" aria-hidden="true">
                <div className="barFill" style={{ width: quotaPct + "%" }} />
              </div>
              <b>{used}</b>
            </div>
            <p className="summary">
              Warning threshold: {db.settings.warning} · Daily cap:{" "}
              {db.settings.cap} deliveries
            </p>
          </div>,
        )}
        <div className="splitEqual">
          {section(
            "Message volume by channel",
            <Bars
              rows={[
                ["Outbound replies", outboundMsgs],
                ["Inbound enquiries", inboundMsgs],
                ["Campaign broadcasts", broadcastTotal],
                ["AI previews", aiPreviews],
              ]}
            />,
          )}
          {section(
            "Cost & governance",
            <dl>
              {[
                ["Meta messaging", "No charge in demo"],
                ["CRM software", "Local workspace"],
                ["AI usage", "No charge in demo"],
                ["Warning threshold", db.settings.warning + " / day"],
                ["Daily cap", db.settings.cap + " / day"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>,
          )}
        </div>
        {section(
          "Recent messaging activity",
          <Table
            heads={["When", "Channel", "Recipient / Campaign", "Direction"]}
            rows={[
              ...msgs.map((m) => ({
                t: m.created,
                row: [
                  when(m.created),
                  "1-to-1 WhatsApp",
                  customer(m.customer)?.name || "Customer",
                  status(m.direction),
                ],
              })),
              ...campaigns
                .filter((r) => r.delivered)
                .map((r) => ({
                  t: r.created,
                  row: [
                    when(r.created),
                    "Broadcast",
                    `${r.name} (${r.delivered})`,
                    status("Simulated delivery"),
                  ],
                })),
            ]
              .sort((a, b) => b.t.localeCompare(a.t))
              .slice(0, 12)
              .map((x) => x.row)}
          />,
        )}
      </>
    );
  } else if (page === "Response monitoring") {
    const list = cs.map((c) => {
      const first = rs
        .filter(
          (r) =>
            r.customer === c.id &&
            (r.kind === "Call" || r.direction === "Outbound"),
        )
        .map((r) => Date.parse(r.created))
        .sort((a, b) => a - b)[0];
      return {
        c,
        first,
        mins: Math.max(
          0,
          Math.floor(((first || Date.now()) - Date.parse(c.created)) / 60000),
        ),
      };
    });
    content = (
      <>
        {section(
          "First employee response",
          <Table
            heads={[
              "Customer",
              "Assigned to",
              "Elapsed",
              "SLA · " + db.settings.sla + " min",
              "Action",
            ]}
            numeric={[2]}
            rows={list.map(({ c, first, mins }) => [
              person(c),
              staff(c.owner),
              formatDuration(mins),
              status(
                first
                  ? "Responded"
                  : mins > db.settings.sla
                    ? "Overdue"
                    : "Pending",
              ),
              btn("Assign", () => open("Customer", c)),
            ])}
          />,
        )}
      </>
    );
  } else if (page === "Reactivation") {
    const inactive = cs.filter(
      (c) =>
        c.stage === "Lost" ||
        Math.max(
          Date.parse(c.created),
          ...rs
            .filter((r) => r.customer === c.id)
            .map((r) => Date.parse(r.created)),
        ) <
          Date.now() - 14 * 86400000,
    );
    content = (
      <Table
        heads={[
          "Customer",
          "Stage",
          "Consent",
          "Top available match",
          "Action",
        ]}
        rows={inactive.map((c) => [
          person(c),
          status(c.stage),
          status(c.consent ? "Recorded" : "Excluded"),
          props
            .filter((p) => p.availability === "Available")
            .sort(
              (a, b) =>
                match(c, b, db.settings.weights).score -
                match(c, a, db.settings.weights).score,
            )[0]?.name || "—",
          c.consent
            ? btn("Prepare draft", () =>
                open("Campaign", undefined, undefined, {
                  name: "Reconnect with " + c.name,
                  recipients: [c.id],
                }),
              )
            : <small>No consent</small>,
        ])}
      />
    );
  } else if (page === "Property detail") {
    const p = props.find((x) => x.id === detail);
    if (!p) content = <p className="emptyState">Property unavailable.</p>;
    else {
      title = p.name;
      subtitle = `${p.location} · ${p.type} · ${money(p.price)}`;
      actions = (
        <>
          <a className="profileLink" href="#/property-inventory">
            ← Inventory
          </a>
          {A && btn("Edit property", () => open("Property", p))}
          {A &&
            btn(
              "Archive",
              async () => {
                if (
                  confirm("Archive " + p.name + "?") &&
                  (await act("retireProperty", {}, p.id))
                )
                  go("Property inventory");
              },
              false,
              "dangerGhost",
            )}
        </>
      );
      const matched = cs
        .map((c) => ({
          c,
          ...match(c, p, db.settings.weights),
        }))
        .sort((a, b) => b.score - a.score);
      const propVisits = of("Visit").filter((v) => v.property === p.id);
      const imgUrl =
        "/images/" +
        [
          "photo-1600585154340-be6161a56a0c",
          "photo-1600607687939-ce8a6c25118c",
          "photo-1600566753086-00f18fb6b3ea",
          "photo-1600047509782-20d39509f26d",
        ][Math.max(0, props.indexOf(p)) % 4] +
        ".jpg";
      content = (
        <>
          {metric([
            ["Price", money(p.price)],
            ["Bedrooms", p.bhk + " BHK"],
            ["Possession", p.possession],
            ["Availability", p.availability],
          ])}
          <div className="split">
            {section("Property overview", <PropertyDetail row={p} />)}
            <section className="section detailPhoto">
              <img src={imgUrl} alt={p.name} />
            </section>
          </div>
          {section(
            "Matched customers",
            <Table
              heads={["Match", "Customer", "Budget", "Stage", "Matching factors"]}
              numeric={[2]}
              rows={matched.slice(0, 12).map(({ c, score, summary }) => [
                <span
                  className={
                    "pill " + (score >= 75 ? "green" : score >= 50 ? "warn" : "")
                  }
                >
                  {score}%
                </span>,
                person(c),
                money(c.budget),
                status(c.stage),
                <div className="factorChips">
                  {summary.split(" · ").map((part) => (
                    <span
                      key={part}
                      className={
                        "factorChip " +
                        (part.endsWith("✓")
                          ? "ok"
                          : part.endsWith("×")
                            ? "miss"
                            : "partial")
                      }
                    >
                      {part}
                    </span>
                  ))}
                </div>,
              ])}
            />,
          )}
          {section(
            "Site visits for this property",
            <Table
              heads={["When", "Customer", "Status", "Notes"]}
              rows={propVisits.map((v) => [
                when(v.due),
                customer(v.customer)?.name || "Customer",
                status(v.status),
                v.name,
              ])}
            />,
          )}
        </>
      );
    }
  } else if (page === "Campaign detail") {
    const camp = of("Campaign").find((r) => r.id === detail);
    if (!camp) content = <p className="emptyState">Campaign unavailable.</p>;
    else {
      const tpl = of("Template").find((t) => t.id === camp.template);
      const campaignActionLabel: Record<string, string> = {
        Approved: "Approve",
        Schedule: "Schedule",
        "Simulated delivery": "Simulate delivery",
        Paused: "Pause",
        Cancelled: "Cancel",
      };
      const transitions =
        camp.status === "Draft"
          ? ["Approved", "Cancelled"]
          : camp.status === "Approved"
            ? ["Schedule", "Simulated delivery", "Paused", "Cancelled"]
            : camp.status === "Scheduled"
              ? ["Simulated delivery", "Paused", "Cancelled"]
              : camp.status === "Paused"
                ? ["Approved", "Cancelled"]
                : [];
      title = camp.name;
      subtitle = `Status: ${camp.status}${camp.scheduled ? " · Scheduled for " + when(camp.scheduled) : ""}`;
      actions = (
        <>
          <a className="profileLink" href="#/campaigns">
            ← Campaigns
          </a>
          {camp.status === "Draft" &&
            btn("Edit draft", () => open("Campaign", camp))}
          {A &&
            transitions.map((s) => (
              <button
                key={s}
                className={s === "Cancelled" ? "dangerGhost" : undefined}
                onClick={() =>
                  s === "Schedule"
                    ? open("Schedule campaign", camp)
                    : act("campaignStatus", { status: s }, camp.id)
                }
              >
                {campaignActionLabel[s] || s}
              </button>
            ))}
        </>
      );
      const deliveryState =
        camp.delivered > 0
          ? "Delivered (demo)"
          : camp.status === "Scheduled"
            ? "Scheduled"
            : camp.status === "Approved"
              ? "Ready for delivery"
              : camp.status;
      content = (
        <>
          {metric([
            ["Status", camp.status],
            ["Eligible recipients", camp.recipients.length],
            ["Excluded (no consent)", camp.excluded || 0],
            ["Delivered (demo)", camp.delivered || 0],
          ])}
          <div className="splitEqual">
            {section(
              "Template preview",
              tpl ? (
                <div className="playgroundBody">
                  <dl>
                    <div>
                      <dt>Template</dt>
                      <dd>{tpl.name}</dd>
                    </div>
                    <div>
                      <dt>Category</dt>
                      <dd>{tpl.category}</dd>
                    </div>
                    <div>
                      <dt>Language</dt>
                      <dd>{tpl.language}</dd>
                    </div>
                  </dl>
                  <div className="previewCard">
                    <small>Rendered sample</small>
                    <p>
                      {[
                        tpl.header,
                        tpl.body?.replaceAll(
                          "{{name}}",
                          customer(camp.recipients[0])?.name || "Customer",
                        ),
                        tpl.footer,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="empty">No template selected yet.</p>
              ),
            )}
            {section(
              "Campaign summary",
              <dl>
                <div>
                  <dt>Created</dt>
                  <dd>{when(camp.created)}</dd>
                </div>
                <div>
                  <dt>Author</dt>
                  <dd>{staff(camp.author)}</dd>
                </div>
                <div>
                  <dt>Scheduled</dt>
                  <dd>{camp.scheduled ? when(camp.scheduled) : "—"}</dd>
                </div>
                <div>
                  <dt>Delivery day</dt>
                  <dd>{camp.day || "Not yet delivered"}</dd>
                </div>
              </dl>,
            )}
          </div>
          {section(
            "Recipients & delivery status",
            <Table
              heads={["Customer", "Location", "Consent", "Delivery status"]}
              rows={camp.recipients
                .map((cid: string) => customer(cid))
                .filter(Boolean)
                .map((c: Row) => [
                  person(c),
                  c.location,
                  status(c.consent ? "Recorded" : "Excluded"),
                  status(deliveryState),
                ])}
            />,
          )}
        </>
      );
    }
  } else if (page === "My profile") {
    subtitle = "Update your display name and workspace password.";
    actions = btn(
      "Edit profile & password",
      () => open("Profile", undefined, undefined, { name: db.user.name }),
      true,
    );
    content = section(
      "Account details",
      <dl className="dlGrid">
        <div>
          <dt>Display name</dt>
          <dd>{db.user.name}</dd>
        </div>
        <div>
          <dt>Work email</dt>
          <dd>{db.user.email}</dd>
        </div>
        <div>
          <dt>Role</dt>
          <dd>{db.user.role}</dd>
        </div>
        <div>
          <dt>Assigned leads</dt>
          <dd>{cs.filter((c) => c.owner === db.user.id).length}</dd>
        </div>
      </dl>,
    );
  } else if (page === "Import history") {
    const batches = of("Import");
    subtitle = "CSV and Excel customer import batches and duplicate counts.";
    actions = A && btn("Import customers", () => importSet(true), true);
    content = (
      <Table
        heads={["File / Batch", "Imported", "Duplicates skipped", "Total rows", "Imported by", "When"]}
        numeric={[1, 2, 3]}
        rows={batches.map((b) => [
          b.name,
          b.inserted ?? 0,
          b.skipped ?? 0,
          b.total ?? 0,
          b.by || staff(b.author),
          when(b.created),
        ])}
      />
    );
  } else if (page === "Notifications") {
    const todayStr = new Date().toDateString();
    const todayVisits = visits.filter(
      (v) => new Date(v.due).toDateString() === todayStr,
    );
    const awaiting = cs.filter(
      (c) =>
        !rs.some(
          (r) =>
            r.customer === c.id &&
            (r.kind === "Call" || r.direction === "Outbound"),
        ) &&
        (Date.now() - Date.parse(c.created)) / 60000 > db.settings.sla,
    );
    const drafts = of("Campaign").filter((r) => r.status === "Draft");
    const dayKey = new Date().toLocaleDateString("en-CA", {
      timeZone: "Asia/Kolkata",
    });
    const usedToday = of("Campaign")
      .filter((r) => r.day === dayKey)
      .reduce((n, r) => n + (r.delivered || 0), 0);
    const alerts: { title: string; detail: string; level: string; to: string }[] = [
      ...(overdue.length
        ? [
            {
              title: `${overdue.length} overdue follow-ups`,
              detail: "Open follow-up tasks past their scheduled time.",
              level: "Overdue",
              to: "#/follow-ups?filter=Overdue",
            },
          ]
        : []),
      ...(todayVisits.length
        ? [
            {
              title: `${todayVisits.length} site visits scheduled today`,
              detail: "Check today's property walkthrough schedule.",
              level: "Today",
              to: "#/site-visits",
            },
          ]
        : []),
      ...(awaiting.length
        ? [
            {
              title: `${awaiting.length} leads past ${db.settings.sla} min first-response SLA`,
              detail: "Uncontacted enquiries exceeding SLA threshold.",
              level: "Overdue",
              to: A ? "#/response-monitoring" : "#/customers",
            },
          ]
        : []),
      ...(A && usedToday >= db.settings.warning
        ? [
            {
              title: `Daily broadcast usage at ${usedToday}/${db.settings.cap}`,
              detail: "Approaching or reached daily campaign delivery cap.",
              level: "Overdue",
              to: "#/message-usage",
            },
          ]
        : []),
      ...(A && drafts.length
        ? [
            {
              title: `${drafts.length} campaign drafts awaiting review`,
              detail: "Draft campaigns ready for approval or scheduling.",
              level: "Pending",
              to: "#/campaigns",
            },
          ]
        : []),
    ];
    subtitle = "Live operational alerts computed from saved workspace records.";
    content = section(
      "Active alerts",
      alerts.length ? (
        <div className="attention">
          {alerts.map((a) => (
            <a key={a.title} href={a.to}>
              <div>
                <strong>{a.title}</strong>
                <small style={{ display: "block" }}>{a.detail}</small>
              </div>
              {status(a.level)}
              <ChevronRight size={14} />
            </a>
          ))}
        </div>
      ) : (
        <p className="empty">All clear — no pending alerts.</p>
      ),
    );
  }

  return (
    <>
      <div className="pageHead">
        <div>
          <small>
            {groups.find((g) => g.includes(page))?.[0] || "Workspace"}
          </small>
          <h1>{title === "Overview" ? "Workspace overview" : title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <div className="tools">{actions}</div>
      </div>
      {content}
      {importing && (
        <ImportCustomers
          close={() => importSet(false)}
          saved={async () => {
            await refresh();
            tell("Import complete. Counts recorded in audit history.");
          }}
        />
      )}
    </>
  );
}

function averageResponse(customers: Row[], records: Row[]) {
  const times = customers.flatMap((c) => {
    const first = records
      .filter(
        (r) =>
          r.customer === c.id &&
          (r.kind === "Call" || r.direction === "Outbound"),
      )
      .map((r) => Date.parse(r.created))
      .sort((a, b) => a - b)[0];
    return first ? [Math.max(0, first - Date.parse(c.created))] : [];
  });
  return times.length
    ? formatDuration(
        Math.round(times.reduce((a, b) => a + b, 0) / times.length / 60000),
      )
    : "—";
}

function countBy(rs: Row[], key: string) {
  return rs.reduce((o: Record<string, number>, r) => {
    const k = r[key] || "Unspecified";
    o[k] = (o[k] || 0) + 1;
    return o;
  }, {});
}

function Bars({ rows }: { rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <div className="bars">
      {rows.length ? (
        rows.map(([k, v]) => (
          <div className="barRow" key={k}>
            <span>{k}</span>
            <div className="barTrack" aria-hidden="true">
              <div
                className="barFill"
                style={{ width: Math.max(4, Math.round((v / max) * 100)) + "%" }}
              />
            </div>
            <b>{v}</b>
          </div>
        ))
      ) : (
        <p className="empty">No records in this period.</p>
      )}
    </div>
  );
}

function Timeline({ rows }: { rows: Row[] }) {
  return (
    <div className="timeline">
      {rows.length ? (
        rows.map((r) => (
          <div key={r.id}>
            <i />
            <section>
              <small>
                {r.kind} · {when(r.created)}
              </small>
              <p>{r.name}</p>
            </section>
          </div>
        ))
      ) : (
        <p className="empty">No activity recorded yet.</p>
      )}
    </div>
  );
}

function PropertyDetail({ row: p }: { row: Row }) {
  return (
    <dl className="propertyDetail dlGrid">
      {Object.entries({
        Location: p.location,
        Type: p.type,
        Price: money(p.price),
        Bedrooms: p.bhk,
        Availability: status(p.availability),
        Possession: p.possession,
        Amenities: p.amenities || "—",
        Description: p.description || "—",
      }).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Calendar({
  rows,
  weekly,
  customerName,
  edit,
}: {
  rows: Row[];
  weekly: boolean;
  customerName: (id: string) => string;
  edit: (r: Row) => void;
}) {
  const [offset, step] = useState(0),
    start = new Date();
  if (weekly) start.setDate(start.getDate() - start.getDay() + 7 * offset);
  else start.setMonth(start.getMonth() + offset, 1);
  const length = weekly
    ? 7
    : new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  const leading = weekly ? 0 : start.getDay();
  const todayStr = new Date().toDateString();

  const headerLabel = weekly
    ? (() => {
        const end = new Date(start);
        end.setDate(end.getDate() + 6);
        return `${date(start.toISOString())} – ${date(end.toISOString())}`;
      })()
    : start.toLocaleDateString("en-IN", {
        month: "long",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      });

  return (
    <section className="calendarWrap">
      <div className="line">
        <button onClick={() => step(offset - 1)}>Previous</button>
        <h3>{headerLabel}</h3>
        <button onClick={() => step(offset + 1)}>Next</button>
      </div>
      <div className="calendar">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <div key={d} className="calHead">
            {d}
          </div>
        ))}
        {Array.from({ length: leading }, (_, i) => (
          <div key={"pad-" + i} className="calPad" aria-hidden="true" />
        ))}
        {Array.from({ length }, (_, i) => {
          const d = new Date(start);
          d.setDate(d.getDate() + i);
          const isToday = d.toDateString() === todayStr;
          const dayRows = rows.filter(
            (r) => new Date(r.due).toDateString() === d.toDateString(),
          );
          return (
            <div key={i} className={isToday ? "calCell today" : "calCell"}>
              <small>
                {d.toLocaleDateString("en-IN", {
                  day: "numeric",
                  ...(weekly ? { month: "short" } : {}),
                })}
              </small>
              {dayRows.map((r) => (
                <button
                  key={r.id}
                  className="calEvent"
                  title={`${when(r.due)} · ${customerName(r.customer)}`}
                  onClick={() => edit(r)}
                >
                  {new Date(r.due).toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: "Asia/Kolkata",
                  })}{" "}
                  · {customerName(r.customer).split(" ")[0]}
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
