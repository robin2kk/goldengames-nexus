import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
const require = createRequire(import.meta.url);
const { buildSync } = createRequire(require.resolve("wrangler"))("esbuild");
const bundle = buildSync({
  entryPoints: ["app/rich.tsx"], platform:"node", bundle:true, write:false,
  jsx:"automatic", format:"cjs", external:["react"],
}).outputFiles[0].text;
const mod = {exports:{}};
new Function("module","exports","require",bundle)(mod,mod.exports,require);
const render = text => renderToStaticMarkup(createElement(mod.exports.Rich,{text,ugc:true}));
assert.equal(render("Últimas noticias 1.2.0!"), '<div class="story-copy"><p>Últimas noticias 1.2.0!</p></div>');
assert.match(render("1. item"), /<ol>/);
assert.match(render("Visit www.example.com"), /href="http:\/\/www.example.com\/"/);
assert.match(render("**Update**"), /<strong>Update<\/strong>/);
assert.match(render("[More](https://example.org)"), /noopener noreferrer ugc nofollow/);
assert.doesNotMatch(render('[x](javascript:alert) <script>alert(1)</script> ![img](https://example.org)'), /<script|href=|<img/);
console.log("PASS plain text, Markdown, links and unsafe content");
