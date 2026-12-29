// The question before a visit to the 3D map is recorded: node --test tools/map_visits.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { CLARITY_ID, VISITS, withVisits } from "./map_visits.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const code = /<script>([\s\S]*)<\/script>/.exec(VISITS)[1];
const visit = ({ said = null, host = "pantnagar-io.github.io", gpc = false } = {}) => {
  const kept = new Map(said ? [["map-visits", said]] : []), loaded = [], mask = [], box = { hidden: true };
  const w = { location: { hostname: host }, navigator: { globalPrivacyControl: gpc }, localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }, document: { getElementById: () => box, documentElement: { setAttribute: (...a) => mask.push(a) }, createElement: () => ({}), head: { append: (s) => loaded.push(s.src) } } };
  w.window = w; vm.runInNewContext(code, w); return { box, loaded, mask, kept, w, tap: (v) => box.onclick({ target: { dataset: { v } } }) };
};
test("nothing is loaded before a yes, and never after a no", () => {
  const a = visit(); assert.equal(a.box.hidden, false); assert.deepEqual(a.loaded, []); a.tap("no"); assert.equal(a.box.hidden, true); assert.deepEqual(a.loaded, []); assert.equal(a.kept.get("map-visits"), "no");
  const b = visit({ said: "no" }); assert.equal(b.box.hidden, true); assert.deepEqual(b.loaded, []);
  for (const o of [{ host: "localhost" }, { gpc: true }]) { const c = visit(o); assert.equal(c.box.hidden, true); assert.deepEqual(c.loaded, []); }
});
test("a yes loads it once, hides all text, and refuses advertising", () => {
  const a = visit(); a.tap("yes"); assert.deepEqual(a.loaded, ["https://www.clarity.ms/tag/" + CLARITY_ID]); assert.deepEqual(a.mask, [["data-clarity-mask", "true"]]);
  assert.deepEqual(JSON.parse(JSON.stringify(a.w.clarity.q.map((q) => [...q]))), [["consentv2", { ad_Storage: "denied", analytics_Storage: "granted" }]]);
  assert.equal(visit({ said: "yes" }).loaded.length, 1);
});
test("only the 3D page gets it, and the policy says so", () => {
  assert.equal(withVisits("<body>x</body>").match(/id="visits"/g).length, 1); assert.throws(() => withVisits("x"));
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(path.join(d, f.name)) : [path.join(d, f.name)]));
  for (const f of [...walk(path.join(root, "campus/app")), ...walk(path.join(root, "campus/tuktuk"))].filter((f) => /\.(js|html)$/.test(f))) assert.doesNotMatch(fs.readFileSync(f, "utf8"), /clarity\.ms/, f);
  const p = fs.readFileSync(path.join(root, "campus/legal/privacy.html"), "utf8"); assert.match(p, /id="visits"/); assert.match(p, /Microsoft Clarity/); assert.match(p, /map-visits/);
});
