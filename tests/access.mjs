import { createRequire } from "node:module";
import assert from "node:assert/strict";
const tools = createRequire(createRequire(import.meta.url).resolve("wrangler"));
const { Miniflare } = tools("miniflare");
const { buildSync } = tools("esbuild");
const script = buildSync({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
import {POST as transfers} from "./app/api/admin/transfers/route";
import {POST as analytics} from "./app/api/admin/analytics/route";
import {POST as library} from "./app/api/admin/library/route";
export default {fetch(r){return ({transfers,analytics,library})[new URL(r.url).pathname.slice(1)](r)}}`,
  },
  bundle: true,
  write: false,
  external: ["cloudflare:workers"],
  format: "esm",
  alias: { "next/headers": "./tests/no-headers.mjs" },
}).outputFiles[0].text;
const options = {
  modules: true,
  script,
  compatibilityDate: "2026-05-22",
  compatibilityFlags: ["nodejs_compat"],
};
const mf = new Miniflare({
  ...options,
  bindings: {
    ENVIRONMENT: "production",
    CF_ACCESS_TEAM_DOMAIN: "https://test.cloudflareaccess.com",
    CF_ACCESS_AUD: "test",
    ADMIN_EMAILS: "test@example.invalid",
  },
});
try {
  for (const origin of [
    "https://example.test",
    "https://test.example.workers.dev",
  ]) {
    for (const route of ["transfers", "analytics", "library"]) {
      const response = await mf.dispatchFetch(origin + "/" + route, {
        method: "POST",
        headers: {
          origin,
          "cf-access-authenticated-user-email": "test@example.invalid",
        },
      });
      assert.equal(response.status, 401);
    }
  }
  console.log(
    "PASS identity header alone denied on both hosts for all three routes",
  );
  await mf.setOptions({
    ...options,
    bindings: {
      ENVIRONMENT: "development",
      DEV_ADMIN_EMAIL: "test@example.invalid",
    },
  });
  for (const [group, start, end, status] of [
    ["Overview", "2026-02-30", "2026-03-01", 400],
    ["Overview", "2025-01-01", "2025-06-01", 400],
    ["Unknown", "2025-01-01", "2025-01-01", 400],
    ["Overview", "2025-01-01", "2025-01-01", 503],
  ]) {
    const origin = "https://example.test";
    const body = JSON.stringify({ group, start, end, compare: false });
    const response = await mf.dispatchFetch(origin + "/analytics", {
      method: "POST",
      body,
      headers: { origin, "content-length": String(body.length) },
    });
    assert.equal(response.status, status);
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
  console.log("PASS report validation, no-store and disconnected state");
} finally {
  await mf.dispose();
}
