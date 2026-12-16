"use client";
import { useState } from "react";
import { Files } from "./files";
const tabs = {
  Overview: "Overview",
  Country: "Audience by Country",
  Device: "Devices",
  Browser: "Browsers",
  OS: "Operating systems",
  Sources: "Traffic Sources",
  Content: "Top Performing Content",
  Downloads: "Download Analytics",
  Performance: "Website Performance",
};
const presets = [
  "Today",
  "Yesterday",
  "This Week",
  "Last 7 Days",
  "Last 30 Days",
  "Last 90 Days",
  "This Month",
  "Last Month",
  "Custom Date Range",
];
const iso = (n: number) => new Date(n).toISOString().slice(0, 10);
function range(p: string) {
  const d = new Date(),
    t = Date.now(),
    day = 86400000;
  const first = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const last = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1);
  if (p === "Last Month") return [iso(last), iso(first - day)];
  if (p === "Yesterday") return [iso(t - day), iso(t - day)];
  return [
    iso(
      p === "This Month"
        ? first
        : p === "This Week"
          ? t - day * ((d.getUTCDay() + 6) % 7)
          : t - day * (Number(p.match(/\d+/)?.[0] || 1) - 1),
    ),
    iso(t),
  ];
}
type Row = {
  label: string;
  title?: string;
  category?: string;
  bytes?: number;
  published?: string;
  count: number;
  visits?: number;
};
type Report = {
  current: Row[];
  previous: Row[];
  source: string;
  time: string;
  error?: string;
};
function aggregate(rows: Row[]) {
  const map = new Map<string, Row>();
  for (const r of rows) {
    const prior = map.get(r.label);
    map.set(r.label, {
      ...r,
      count: r.count + (prior?.count || 0),
      visits:
        r.visits === undefined ? undefined : r.visits + (prior?.visits || 0),
    });
  }
  return Array.from(map.values());
}
function csv(v: unknown) {
  const s = String(v ?? "");
  return '"' + (/^[\s=+@-]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
}
export function Tools() {
  const [tab, select] = useState("");
  return (
    <section className="nexus-tools">
      <div className="tools">
        {["Files", "Analytics"].map((x) => (
          <button
            key={x}
            aria-pressed={tab === x}
            onClick={() => select(tab === x ? "" : x)}
          >
            {x}
          </button>
        ))}
      </div>
      {tab === "Files" ? <Files /> : tab === "Analytics" ? <Analytics /> : null}
    </section>
  );
}
function rollup(rows: Row[], interval: string) {
  if (interval === "Day") return rows;
  return aggregate(
    rows.map((r) => {
      const d = new Date(r.label + "T00:00:00Z");
      if (interval === "Week")
        d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
      else d.setUTCDate(1);
      return { ...r, label: iso(d.getTime()) };
    }),
  );
}
function Analytics() {
  const [interval, groupBy] = useState("Day");
  const [group, choose] = useState("Overview"),
    [preset, set] = useState("Last 7 Days"),
    [[start, end], dates] = useState(() => range("Last 7 Days")),
    [compare, toggle] = useState(false),
    [report, show] = useState<Report>(),
    [busy, load] = useState(false),
    [message, note] = useState(""),
    [category, filter] = useState(""),
    [metric, pick] = useState("count");
  function reset() {
    groupBy("Day");
    show(undefined);
    note("");
    filter("");
    pick("count");
  }
  async function refresh() {
    load(true);
    note("");
    show(undefined);
    try {
      const res = await fetch("/api/admin/analytics", {
        method: "POST",
        body: JSON.stringify({ group, start, end, compare }),
      });
      const data = (await res.json()) as Report;
      if (!res.ok || !data.current)
        throw Error(data.error || "Report unavailable");
      show(data);
    } catch (e) {
      note(e instanceof Error ? e.message : "Unable to connect");
    } finally {
      load(false);
    }
  }
  const http = ["Downloads", "Performance"].includes(group),
    daily = ["Overview", "Performance"].includes(group);
  const rows = rollup(aggregate(report?.current || []), interval).filter(
    (r) => !category || r.category === category,
  );
  const prior = aggregate(report?.previous || []);
  const val = (r: Row) => (metric === "visits" ? r.visits : r.count);
  const max = Math.max(1, ...rows.map((r) => val(r) || 0));
  const total = rows.reduce((s, r) => s + (val(r) || 0), 0);
  const label = http
    ? "HTTP requests"
    : metric === "visits"
      ? "Visits"
      : "Page views";
  const limit =
    group === "Downloads"
      ? "Successful GET requests (200). Retries may repeat. Partial responses excluded. Completion unknown."
      : http
        ? "Zone HTTP traffic, including non-page requests. Worker CPU and visitor timing unavailable."
        : "Sampled browser events. Visits are entries, not unique people. Missing referrers include direct and unknown traffic.";
  const detail = rows
    .sort((a, b) =>
      daily ? a.label.localeCompare(b.label) : (val(b) || 0) - (val(a) || 0),
    )
    .map((r) => {
      const previous = prior.find(
        (p) =>
          p.label ===
          (daily
            ? iso(
                Date.parse(r.label) -
                  (Date.parse(end) - Date.parse(start) + 86400000),
              )
            : r.label),
      );
      const before = previous && val(previous),
        value = val(r);
      return {
        ...r,
        before,
        value,
        change:
          before && value !== undefined
            ? (((value - before) * 100) / before).toFixed(1) + "%"
            : "—",
      };
    });
  function download() {
    const data = [
      [
        "Report",
        group,
        preset,
        daily ? interval : "",
        start,
        end,
        "UTC",
        report?.source,
        report?.time,
      ],
      ["Limitations", limit, "Top 100 groups before filtering"],
      [
        "Item",
        "Title",
        "Category",
        "Published",
        "Bytes",
        label,
        "Previous",
        "Change",
      ],
      ...detail.map((r) => [
        r.label,
        r.title,
        r.category,
        r.published,
        r.bytes,
        r.value,
        r.before,
        r.change,
      ]),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([data.map((row) => row.map(csv).join(",")).join("\r\n")], {
        type: "text/csv;charset=utf-8",
      }),
    );
    a.download = group + "-" + start + "-" + end + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <div className="studio">
      <h2>Analytics</h2>
      <fieldset disabled={busy}>
        <div className="tools">
          {Object.entries(tabs).map(([id, title]) => (
            <button
              key={id}
              aria-pressed={id === group}
              onClick={() => {
                choose(id);
                reset();
              }}
            >
              {title}
            </button>
          ))}
        </div>
        <div className="tools">
          <select
            aria-label="Period"
            value={preset}
            onChange={(e) => {
              set(e.target.value);
              dates(range(e.target.value));
              reset();
            }}
          >
            {presets.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <input
            type="date"
            aria-label="Start UTC"
            value={start}
            onChange={(e) => {
              dates([e.target.value, end]);
              set(presets[8]);
              reset();
            }}
          />{" "}
          –{" "}
          <input
            type="date"
            aria-label="End UTC"
            value={end}
            onChange={(e) => {
              dates([start, e.target.value]);
              set(presets[8]);
              reset();
            }}
          />{" "}
          UTC
          <label>
            <input
              type="checkbox"
              checked={compare}
              onChange={() => {
                toggle(!compare);
                reset();
              }}
            />{" "}
            Compare previous period
          </label>
          <button onClick={refresh}>
            {busy ? "Loading…" : "Refresh Analytics"}
          </button>
        </div>
      </fieldset>
      <p role="status">
        {message ||
          (!report
            ? "Refresh to request an aggregate report."
            : report.source + " · " + new Date(report.time).toLocaleString())}
      </p>
      <p>
        {limit} Up to 100 groups before filtering. Coverage depends on retention
        and plan.
      </p>
      {report && (
        <>
          <div className="tools">
            {daily && !compare && (
              <select
                aria-label="Group by"
                value={interval}
                onChange={(e) => groupBy(e.target.value)}
              >
                <option>Day</option>
                <option>Week</option>
                <option>Month</option>
              </select>
            )}
            {!http && (
              <select
                aria-label="Metric"
                value={metric}
                onChange={(e) => pick(e.target.value)}
              >
                <option value="count">Page views</option>
                <option value="visits">Visits</option>
              </select>
            )}
            {report.current.some((r) => r.category) && (
              <select
                aria-label="Category"
                value={category}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">All categories</option>
                {Array.from(new Set(report.current.map((r) => r.category))).map(
                  (c) => (
                    <option key={c}>{c}</option>
                  ),
                )}
              </select>
            )}
            {!!detail.length && (
              <button onClick={download}>Reports · Export CSV</button>
            )}
          </div>
          {!rows.length || rows.every((r) => val(r) === undefined) ? (
            <p>Not enough data available.</p>
          ) : (
            <>
              <article>
                <b>
                  {label} · {total.toLocaleString()}
                </b>{" "}
                across displayed rows
              </article>
              {daily && (
                <div className="trend" aria-label="Timeline">
                  {detail.map((r) => (
                    <button
                      key={r.label}
                      style={{
                        height: Math.max(4, (100 * (r.value || 0)) / max) + "%",
                      }}
                      aria-label={r.label + " · " + r.value}
                      title={r.label + " · " + r.value}
                    >
                      <span>
                        {r.label} · {r.value}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <div className="story-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Group</th>
                      <th>{label}</th>
                      <th>Share</th>
                      {compare && (
                        <>
                          <th>Previous</th>
                          <th>Change</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {detail.map((r) => (
                      <tr key={r.label}>
                        <td>
                          {r.title ? (
                            <>
                              <a href={r.label}>{r.title}</a>
                              <small>
                                {" "}
                                {r.category} · {r.published?.slice(0, 10)}{" "}
                                {r.bytes ? r.bytes + " bytes" : ""}
                              </small>
                            </>
                          ) : (
                            r.label
                          )}
                        </td>
                        <td>
                          <meter
                            title={String(r.value)}
                            max={max}
                            value={r.value || 0}
                          />{" "}
                          {r.value ?? "—"}
                        </td>
                        <td>
                          {total
                            ? (((r.value || 0) * 100) / total).toFixed(1) + "%"
                            : "—"}
                        </td>
                        {compare && (
                          <>
                            <td>{r.before ?? "—"}</td>
                            <td>{r.change}</td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
