import { createRequire } from "node:module";
import assert from "node:assert/strict";
const tools = createRequire(createRequire(import.meta.url).resolve("wrangler"));
const { Miniflare } = tools("miniflare");
const { buildSync } = tools("esbuild");
const script = buildSync({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
import {GET} from "./app/api/images/[id]/route";
export default {fetch(r){return GET(r,{params:Promise.resolve({id:"22"})})}}`,
  },
  bundle: true, write: false, external: ["cloudflare:workers"], format: "esm",
}).outputFiles[0].text;
const mf = new Miniflare({
  modules: true, script, compatibilityDate: "2026-05-22",
  d1Databases: ["DB"], r2Buckets: ["BUCKET"],
});
try {
  const db = await mf.getD1Database("DB");
  const bucket = await mf.getR2Bucket("BUCKET");
  await db.exec("CREATE TABLE posts(id INTEGER PRIMARY KEY,status TEXT,image_key TEXT,image_type TEXT)");
  await db.exec("INSERT INTO posts VALUES(22,'published','cover','image/png')");
  const get = tag => mf.dispatchFetch("https://example.test/api/images/22", {
    headers: tag ? {"if-none-match":tag} : {},
  });
  assert.equal((await get()).status, 404);
  await bucket.put("cover", "fixture");
  const first = await get();
  const tag = first.headers.get("etag");
  assert.ok(tag);
  assert.equal(await first.text(), "fixture");
  const cached = await get(tag);
  assert.equal(cached.status, 304);
  assert.equal(cached.headers.get("etag"), tag);
  assert.equal(await cached.text(), "");
  await bucket.put("cover", "updated");
  const changed = await get(tag);
  assert.equal(changed.status, 200);
  assert.equal(await changed.text(), "updated");
  await db.exec("UPDATE posts SET status='draft'");
  assert.equal((await get(changed.headers.get("etag"))).status, 404);
  console.log("PASS missing, unchanged, updated and unpublished covers");
} finally {
  await mf.dispose();
}
