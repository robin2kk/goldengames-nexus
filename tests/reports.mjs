import assert from "node:assert/strict";
import { reportView } from "../app/admin/report.ts";

const options = {
  start: "2026-11-29", end: "2026-12-02", group: "Overview",
  preset: "Custom Date Range", interval: "Day", category: "",
  metric: "count", compare: false,
};
const fixture = {
  source: "Fixture", time: "2026-12-03T00:00:00Z",
  current: ["2026-11-29","2026-11-30","2026-12-01","2026-12-02"]
    .map((label, i) => ({label, count:i+1, visits:1})),
  previous: [{label:"2026-11-25",count:2}],
};
const exportsForReview = [];
function verify(report, settings, expected) {
  const view = reportView(report, {...options, ...settings});
  assert.deepEqual(view.detail.map(row => row.value), expected);
  assert.equal(view.total, expected.reduce((a,b) => a+b, 0));
  const csv = view.exportCsv();
  assert.match(csv, /"Start UTC","End UTC","Source"/);
  assert.ok(csv.includes('"2026-11-29","2026-12-02","Fixture"'));
  exportsForReview.push(csv);
  return view;
}
assert.equal(verify(fixture, {compare:true}, [1,2,3,4]).detail[0].change, "-50.0%");
verify(fixture, {interval:"Week"}, [1,9]);
verify(fixture, {interval:"Month"}, [3,7]);
verify(fixture, {metric:"visits"}, [1,1,1,1]);
verify(fixture, {group:"Performance"}, [1,2,3,4]);
for (const group of ["Sources","Country","Device","OS","Browser","Content","Downloads"]) {
  const current = [
    {label:"sample", category:"PS5", count:3, title:'=A1,"ñ"\nB'},
    {label:"second", category:"PS5", count:2, title:"@example"},
    {label:"excluded-fixture", category:"PS4", count:90},
  ];
  const view = verify({...fixture, current}, {group,category:"PS5"}, [3,2]);
  assert.ok(view.exportCsv().includes("'=A1,"));
  assert.ok(!view.exportCsv().includes("excluded-fixture"));
}
if (process.argv.includes("--json")) console.log(JSON.stringify(exportsForReview));
else console.log("PASS 12 report fixtures, UTC buckets, comparisons, filters and CSV");
