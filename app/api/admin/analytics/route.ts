import { env } from "cloudflare:workers";
import { assertSameOrigin, requireAdmin } from "../content-utils";

const reply = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const day = 86400000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const groups = {
  Overview: "date",
  Country: "countryName",
  Device: "deviceType",
  Browser: "userAgentBrowser",
  OS: "userAgentOS",
  Sources: "refererHost",
  Content: "requestPath",
  Downloads: "clientRequestPath",
  Performance: "date",
};
let nextQuery = 0;
type Group = {
  count: number;
  sum?: { visits: number };
  dimensions: Record<string, string>;
};
type Result = Record<string, Group[]>;
type Article = {
  id: number;
  title: string;
  platform: string;
  created_at: string;
  download_name: string;
  download_size: number;
};
export async function POST(req: Request) {
  const origin = assertSameOrigin(req);
  if (origin) return origin;
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  if (Number(req.headers.get("content-length") || Infinity) > 1024)
    return reply({ error: "Invalid request" }, 400);
  const params = (await req.json().catch(() => null)) as {
    start: string;
    end: string;
    group: keyof typeof groups;
    compare: boolean;
  } | null;
  const valid = (d: string) =>
    typeof d === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) &&
    iso(Date.parse(d)) === d;
  if (
    !params ||
    !valid(params.start) ||
    !valid(params.end) ||
    !Object.hasOwn(groups, params.group) ||
    typeof params.compare !== "boolean"
  )
    return reply({ error: "Invalid date or report" }, 400);
  const { start, end, group, compare } = params;
  const from = Date.parse(start),
    to = Date.parse(end),
    span = to - from + day;
  if (span < day || span > 90 * day || to > Date.now())
    return reply(
      { error: "Choose up to 90 days ending today or earlier." },
      400,
    );
  const download = group === "Downloads",
    zone = download || group === "Performance",
    dim = groups[group];
  const tag = zone ? env.ANALYTICS_ZONE : env.ANALYTICS_ACCOUNT;
  if (!env.ANALYTICS_TOKEN || !tag || !/^[a-f0-9]{32}$/i.test(tag))
    return reply(
      {
        error:
          "Analytics is not connected. Read-only configuration requires owner approval.",
      },
      503,
    );
  if (nextQuery > Date.now())
    return reply({ error: "Wait a few seconds before refreshing." }, 429);
  nextQuery = Date.now() + 5000;
  const scope = zone ? "zones" : "accounts";
  function block(alias: string, a: string, z: string) {
    const filters = zone
      ? 'clientRequestHTTPHost:"goldengamesnexus.com",requestSource:"eyeball"' +
        (download
          ? ',clientRequestPath_like:"/api/files/%",clientRequestHTTPMethodName:"GET",edgeResponseStatus:200'
          : "")
      : 'requestHost:"goldengamesnexus.com"';
    return (
      alias +
      ":" +
      (zone
        ? "httpRequestsAdaptiveGroups"
        : "rumPageloadEventsAdaptiveGroups") +
      '(limit:100,filter:{date_geq:"' +
      a +
      '",date_leq:"' +
      z +
      '",' +
      filters +
      "},orderBy:[count_DESC]){count dimensions{" +
      dim +
      "} " +
      (zone ? "" : "sum{visits}") +
      "}"
    );
  }
  const query =
    "{viewer{" +
    scope +
    "(filter:{" +
    (zone ? "zoneTag" : "accountTag") +
    ':"' +
    tag +
    '"}){' +
    block("current", start, end) +
    (compare ? block("previous", iso(from - span), iso(from - day)) : "") +
    "}}}";
  try {
    const response = await fetch(
      "https://api.cloudflare.com/client/v4/graphql",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + env.ANALYTICS_TOKEN,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query }),
        signal: AbortSignal.timeout(12000),
      },
    );
    const data = (await response.json()) as {
      errors?: unknown[];
      data?: { viewer: Record<string, Result[]> };
    };
    const result = data.data?.viewer?.[scope]?.[0];
    if (!response.ok || data.errors?.length || !result?.current)
      return reply(
        {
          error:
            "Report unavailable. Check the dataset, plan, permissions and date range.",
        },
        502,
      );
    const items = new Map<number, Article>();
    if ((group === "Content" || download) && env.DB) {
      const ids = [
        ...new Set(
          [...result.current, ...(result.previous || [])]
            .map((r) =>
              Number(
                r.dimensions[dim]?.match(
                  /^\/(?:news|api\/files)\/(\d+)\/?$/,
                )?.[1],
              ),
            )
            .filter(Number.isSafeInteger),
        ),
      ];
      for (let i = 0; i < ids.length; i += 80) {
        const batch = ids.slice(i, i + 80);
        const list = await env.DB.prepare(
          "SELECT id,title,platform,created_at,download_name,download_size FROM posts WHERE status='published' AND id IN (" +
            batch.map(() => "?").join(",") +
            ")",
        )
          .bind(...batch)
          .all<Article>();
        for (const row of list.results) items.set(row.id, row);
      }
    }
    function clean(rows: Group[]) {
      return rows.flatMap<Record<string, unknown>>((r) => {
        let label = r.dimensions[dim] || "Unknown";
        if (group === "Sources") {
          if (!/^[a-z0-9.-]+$/i.test(label) || label === "Unknown")
            label = "Direct or unknown";
          else
            label =
              [
                "google.com",
                "bing.com",
                "youtube.com",
                "youtu.be",
                "x.com",
                "twitter.com",
                "t.co",
                "facebook.com",
                "instagram.com",
                "reddit.com",
                "discord.com",
                "discord.gg",
              ].find((d) => label === d || label.endsWith("." + d)) ||
              "Other websites";
        }
        if (group === "Content" || download) {
          const m = label.match(
            download ? /^\/api\/files\/(\d+)\/?$/ : /^\/news\/(\d+)\/?$/,
          );
          const item = m && items.get(Number(m[1]));
          if (!item) return [];
          return [
            {
              label: "/news/" + item.id,
              title: download ? item.download_name : item.title,
              bytes: download ? item.download_size : undefined,
              category: item.platform,
              published: item.created_at,
              count: r.count,
              visits: r.sum?.visits,
            },
          ];
        }
        return [
          { label: label.slice(0, 80), count: r.count, visits: r.sum?.visits },
        ];
      });
    }
    return reply({
      current: clean(result.current),
      previous: clean(result.previous || []),
      source: zone
        ? "Cloudflare HTTP Analytics"
        : "Cloudflare Web Analytics (RUM)",
      time: new Date().toISOString(),
    });
  } catch {
    return reply({ error: "Cloudflare report could not be loaded." }, 502);
  }
}
