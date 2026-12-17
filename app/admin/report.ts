const iso = (n: number) => new Date(n).toISOString().slice(0, 10);
type Row = {
  label: string;
  title?: string;
  category?: string;
  bytes?: number;
  published?: string;
  count: number;
  visits?: number;
};
export type Report = {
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
  const formula = /^[\s=+@-]/.test(s) && !/^-\d+(?:\.\d+)?%$/.test(s);
  return '"' + (formula ? "'" : "") + s.replaceAll('"', '""') + '"';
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

type Options = {
  group: string;
  interval: string;
  category: string;
  metric: string;
  start: string;
  end: string;
  preset: string;
  compare: boolean;
};
export function reportView(report: Report | undefined, options: Options) {
  const { group, interval, category, metric, start, end, preset, compare } = options;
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
      const previous = !compare ? undefined : prior.find(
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
  function exportCsv() {
    const header = [
      "Report", "Period", "Grouping", "Start UTC", "End UTC", "Source",
      "Generated UTC", "Limitations", "Category filter", "Item", "Title",
      "Category", "Published", "Bytes", label, "Share of displayed total",
      "Compare previous period", "Previous", "Change",
    ];
    const data = detail.map((r) => [
      group, preset, daily ? interval : "", start, end, report?.source,
      report?.time, limit + " Up to 100 groups before filtering.",
      category || "All", r.label, r.title, r.category, r.published, r.bytes,
      r.value, total && r.value !== undefined
        ? ((r.value * 100) / total).toFixed(1) + "%" : "",
      compare ? "Yes" : "No", r.before, compare ? r.change : "",
    ]);
    return [header, ...data].map((row) => row.map(csv).join(",")).join("\r\n");
  }
  return { http, daily, rows, val, max, total, label, limit, detail, exportCsv };
}
