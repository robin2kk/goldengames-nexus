import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const tools = createRequire(createRequire(import.meta.url).resolve("wrangler"));
const { Miniflare } = tools("miniflare");
const { buildSync } = tools("esbuild");
const script = buildSync({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
import {POST as register} from "./app/api/community/register/route";
import {POST as login} from "./app/api/community/login/route";
import {POST as logout} from "./app/api/community/logout/route";
import {POST as post} from "./app/api/community/posts/route";
import {POST as comment} from "./app/api/community/posts/[id]/comments/route";
import {POST as reply} from "./app/api/admin/community/posts/[id]/reply/route";
import {PATCH,DELETE} from "./app/api/admin/community/[type]/[id]/route";
export default {fetch(r){
  const [,route,type,id] = new URL(r.url).pathname.split("/");
  return ({register,login,logout,post,comment,reply,PATCH,DELETE})[route](r,{params:Promise.resolve({type,id})});
}}`,
  },
  bundle: true, write: false, external: ["cloudflare:workers"], format: "esm",
  alias: { "next/headers": "./tests/no-headers.mjs" },
}).outputFiles[0].text;

const origin = "https://example.test";
const keys = { TURNSTILE_SITE_KEY: "local", TURNSTILE_SECRET_KEY: "fixture" };
const account = { username: "sample_user", email: "user@example.test", password: "local-test-only", turnstileToken: "register" };
let calls = 0;
async function outboundService(request) {
  calls++;
  assert.equal(request.url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
  const data = await request.formData();
  assert.equal(data.get("secret"), "fixture");
  const token = data.get("response");
  if (token === "error") return new Response("", { status: 503 });
  if (token === "broken") return new Response("{");
  return Response.json({
    success: token !== "expired",
    hostname: token === "foreign" ? "other.test" : "example.test",
    action: token === "login" ? "community_login" : "community_register",
  });
}
async function run(bindings, test) {
  const mf = new Miniflare({
    modules: true, script, compatibilityDate: "2026-05-22", compatibilityFlags: ["nodejs_compat"],
    d1Databases: ["DB"], bindings, outboundService,
  });
  try {
    const db = await mf.getD1Database("DB");
    for (const sql of readFileSync("drizzle/0004_community.sql","utf8").split("--> statement-breakpoint")) {
      if (sql.trim()) await db.prepare(sql.trim()).run();
    }
    let cookie = "";
    async function send(path, body, status, source = origin) {
      const route = path.split("/")[0];
      const res = await mf.dispatchFetch(origin + "/" + path, {
        method: ["PATCH","DELETE"].includes(route) ? route : "POST",
        headers: { origin: source, cookie, "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await res.json();
      assert.equal(res.status, status, path + " " + JSON.stringify(result));
      if (["login","register"].includes(path) && res.ok) cookie = res.headers.get("set-cookie").split(";")[0];
      return result;
    }
    await test(send, db);
  } finally {
    await mf.dispose();
  }
}
for (const partial of [{}, {TURNSTILE_SITE_KEY:"local"}, {TURNSTILE_SECRET_KEY:"fixture"}]) {
  await run({ ENVIRONMENT:"production", ...partial }, async send => {
    await send("PATCH/posts/1", {status:"approved"}, 401);
    await send("DELETE/comments/1", {}, 401);
    await send("reply/posts/1", {body:"Local test reply"}, 401);
    assert.match((await send("register", account, 400)).error, /Verification/);
    await send("login", account, 400);
  });
}
assert.equal(calls, 0);
const post = { title:"Sample question", body:"Local isolated moderation test", platform:"PS5", kind:"Question" };
await run({ ENVIRONMENT:"development", DEV_ADMIN_EMAIL:"editor@example.test", ...keys }, async (send, db) => {
  await send("register", account, 403, "https://other.test");
  for (const turnstileToken of [null, {}, " ", "x".repeat(2049)]) {
    await send("register", {...account, turnstileToken}, 400);
  }
  assert.equal(calls, 0);
  for (const turnstileToken of ["error","broken","expired","foreign","login"]) {
    await send("register", {...account, turnstileToken}, 400);
  }
  await send("register", account, 201);
  await send("logout", {}, 200);
  await send("post", post, 401);
  await send("login", {...account, identity:account.email, turnstileToken:"login"}, 200);
  assert.equal((await send("post", post, 201)).status, "pending");
  const status = table => db.prepare("SELECT status FROM community_" + table + " WHERE id=1").first("status");
  await send("comment/posts/1", post, 404);
  await send("PATCH/posts/1", {status:"approved"}, 403, "https://other.test");
  assert.equal(await status("posts"), "pending");
  for (const table of ["posts","comments"]) {
    for (const value of ["rejected","approved"]) {
      await send("PATCH/" + table + "/1", {status:value}, 200);
      assert.equal(await status(table), value);
    }
    if (table === "posts") {
      await send("comment/posts/1", post, 201);
      assert.equal(await status("comments"), "pending");
    }
  }
  await send("reply/posts/1", post, 201);
  assert.equal(await db.prepare("SELECT status FROM community_comments WHERE id=2").first("status"), "approved");
  await send("DELETE/comments/1", {}, 200);
  assert.equal(await status("comments"), null);
  await send("DELETE/posts/1", {}, 200);
  assert.equal(await db.prepare("SELECT count(*) AS n FROM community_comments").first("n"), 0);
});
console.log("Community sessions, mocked Siteverify and isolated moderation passed");
