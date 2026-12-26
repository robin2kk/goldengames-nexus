import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
const require = createRequire(import.meta.url);
const { buildSync } = createRequire(require.resolve("wrangler"))("esbuild");
const bundle = buildSync({entryPoints:["app/gaming-gear/page.tsx"],platform:"node",bundle:true,write:false,jsx:"automatic",format:"cjs",external:["react","react/jsx-runtime"]}).outputFiles[0].text;
const mod={exports:{}};
new Function("module","exports","require",bundle)(mod,mod.exports,require);
const html=renderToStaticMarkup(createElement(mod.exports.default));
assert.match(html,/As an Amazon Associate I earn from qualifying purchases\./);
assert.equal((html.match(/Paid link · Amazon\.com/g)||[]).length,6);
const links=[...html.matchAll(/href="(https:\/\/www\.amazon\.com\/s\?[^\"]+)"/g)].map(m=>new URL(m[1].replaceAll("&amp;","&")));
assert.equal(links.length,6);
for(const u of links){assert.equal(u.hostname,"www.amazon.com");assert.equal(u.searchParams.get("tag"),"goldengamesne-20");assert.ok(u.searchParams.get("k"));}
assert.equal(new Set(links.map(u=>u.searchParams.get("k"))).size,6);
assert.equal((html.match(/rel="sponsored nofollow noopener noreferrer"/g)||[]).length,6);
assert.doesNotMatch(html,/<script|<iframe/);
console.log("PASS 6 transparent Amazon search links, disclosure, tag, unique queries and no third-party script");
