import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { Miniflare } = createRequire(require.resolve("wrangler"))("miniflare");
const { buildSync } = createRequire(require.resolve("wrangler"))("esbuild");
const script = buildSync({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
import {POST} from "./app/api/admin/transfers/route";
import {GET} from "./app/api/files/[id]/route";
export default {fetch(r){return r.method==="GET"?GET(r,{params:Promise.resolve({id:"1"})}):POST(r)}}`,
  },
  bundle: true,
  write: false,
  external: ["cloudflare:workers"],
  format: "esm",
  alias: { "next/headers": "./tests/no-headers.mjs" },
}).outputFiles[0].text;
const mf = new Miniflare({
  modules: true,
  script,
  compatibilityDate: "2026-05-22",
  compatibilityFlags: ["nodejs_compat"],
  d1Databases: ["DB"],
  r2Buckets: ["BUCKET"],
  bindings: {
    ENVIRONMENT: "development",
    DEV_ADMIN_EMAIL: "test@example.invalid",
  },
});
const url = "https://example.test";
const call = (action, body, origin = url) =>
  mf.dispatchFetch(url + "/api/admin/transfers?action=" + action, {
    method: "POST",
    body,
    headers: {
      origin,
      ...(body ? { "content-length": String(body.length) } : {}),
    },
  });
const start = (size, name = "test.bin") =>
  call("start", JSON.stringify({ size, name, type: "" }));
async function ok(res) {
  const data = await res.json();
  assert.equal(res.status, 200, JSON.stringify(data));
  return data;
}
try {
  const db = await mf.getD1Database("DB");
  await db.exec(
    readFileSync("drizzle/0005_transfers.sql", "utf8")
      .replaceAll("\n", " ")
      .replaceAll(";", ";\n")
      .trim(),
  );
  await db.exec(
    "CREATE TABLE posts(id INTEGER PRIMARY KEY,status TEXT,download_key TEXT,download_name TEXT,download_type TEXT)",
  );
  const M = 1048576;
  assert.equal((await call("start", "{}", "https://other.test")).status, 403);
  assert.equal((await start(500 * M + 1)).status, 400);
  assert.equal((await start(5, "bad.html")).status, 400);
  assert.equal((await start(5, "../x.bin")).status, 400);
  // A synthetic pending reservation avoids writing gigabytes to the bucket.
  const bucket = await mf.getR2Bucket("BUCKET");
  await bucket.put("quota-fixture", "abc");
  for (const [total, warning] of [
    [7e9 - 1, ""], [7e9, "Storage above 7 GB"],
    [8e9, "Storage above 8 GB"], [9e9 - 1, "Storage above 8 GB"],
    [9e9, null],
  ]) {
    await db.prepare(
      "INSERT INTO transfers(id,owner,name,size,object_key,state,expires) VALUES('held','fixture','held.bin',?,'held','aborting',?)",
    ).bind(total - 3 - 8 * M - 1, Date.now() + 600000).run();
    const result = await start(1);
    if (warning === null) assert.equal(result.status, 409);
    else {
      const session = await ok(result);
      assert.equal(session.warning, warning);
      await ok(await call("cancel&id=" + session.id));
    }
    await db.exec("DELETE FROM transfers WHERE id='held'");
    assert.equal(await db.prepare("SELECT count(*) AS n FROM transfers").first("n"), 0);
  }
  await bucket.delete("quota-fixture");
  console.log("PASS storage thresholds including existing and temporary bytes");
  const x = (await ok(await start(20 * M))).id;
  assert.equal((await start(5)).status, 409);
  assert.equal((await call("finish&id=" + x)).status, 400);
  assert.equal(
    (await call("part&id=" + x + "&n=1", Buffer.alloc(5))).status,
    400,
  );
  await ok(await call("part&id=" + x + "&n=1", Buffer.alloc(8 * M)));
  await ok(await call("cancel&id=" + x));
  assert.equal((await call("finish&id=" + x)).status, 404);
  console.log(
    "PASS origin, limits, extension, traversal, lock, incomplete, cancel",
  );
  const stale = (await ok(await start(12 * M))).id;
  await ok(await call("part&id=" + stale + "&n=1", Buffer.alloc(8 * M)));
  await db.prepare("UPDATE transfers SET owner=? WHERE id=?")
    .bind("other@example.test", stale).run();
  assert.equal((await call("cancel&id=" + stale)).status, 404);
  await db.prepare("UPDATE transfers SET expires=0 WHERE id=?").bind(stale).run();
  const replacement = (await ok(await start(12 * M))).id;
  assert.equal(await db.prepare("SELECT id FROM transfers WHERE id=?").bind(stale).first(), null);
  await ok(await call("cancel&id=" + replacement));
  console.log("PASS transfer ownership and expired multipart cleanup");
  for (const mb of [5, 25, 26, 50, 100, 250, 500]) {
    const { id } = await ok(await start(mb * M));
    const hash = createHash("sha256");
    for (let offset = 0, n = 1; offset < mb; offset += 8, n++) {
      const chunk = Buffer.alloc(Math.min(8, mb - offset) * M, n);
      hash.update(chunk);
      const action = "part&id=" + id + "&n=" + n;
      if (n === 1)
        assert.equal((await call(action, chunk.subarray(0, 99))).status, 400);
      await ok(await call(action, chunk));
      if (n === 1) await ok(await call(action, chunk));
    }
    await ok(await call("finish&id=" + id));
    const { object_key } = await db
      .prepare("SELECT object_key FROM transfers WHERE id=? AND state='ready'")
      .bind(id)
      .first();
    await db
      .prepare(
        "INSERT OR REPLACE INTO posts VALUES(1,'published',?,'test.bin','application/octet-stream')",
      )
      .bind(object_key)
      .run();
    const res = await mf.dispatchFetch(url + "/api/files/1");
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-disposition"), /^attachment/);
    const received = createHash("sha256");
    for await (const chunk of res.body) received.update(chunk);
    assert.equal(received.digest("hex"), hash.digest("hex"));
    await db.exec("DELETE FROM posts");
    await ok(await call("cancel&id=" + id));
    assert.equal(
      (await (await mf.getR2Bucket("BUCKET")).list()).objects.length,
      0,
    );
    console.log("PASS", mb, "MiB retry, duplicate, download SHA256, cleanup");
  }
  await mf.setOptions({
    modules: true,
    script,
    compatibilityDate: "2026-05-22",
    compatibilityFlags: ["nodejs_compat"],
    bindings: { ENVIRONMENT: "production" },
  });
  assert.equal((await start(1)).status, 401);
  console.log("PASS unauthenticated");
} finally {
  await mf.dispose();
}
