// Checks the logic of the tuk-tuk rides' map and pages on the real campus data, without a browser: node --test tools/tuktuk.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { isSecretKey, liteCampus, packCampus, readCampus, unpackCampus } from "./tuktuk_site.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const D = readCampus(root);
const box = { crypto: globalThis.crypto, console, setInterval, clearInterval, setTimeout, atob, Date, Math, addEventListener() {}, navigator: { onLine: true } };
box.window = box;
vm.createContext(box);
for (const f of ["radarGeo.js"]) vm.runInContext(fs.readFileSync(path.join(root, "campus/tuktuk", f), "utf8"), box);
const TT = box.TukTuk, geo = TT.createGeo(D);

test("projection matches the twin and reverses", () => {
  const [x, z] = geo.toXZ(29.0305, 79.5035);
  assert.ok(Math.abs(z + 0.01 * 110540) < 0.01 && Math.abs(x - 0.01 * 111320 * Math.cos((29.0205 * Math.PI) / 180)) < 0.01);
  const [la, lo] = geo.toLL(x, z);
  assert.ok(Math.abs(la - 29.0305) < 1e-9 && Math.abs(lo - 79.5035) < 1e-9);
});
test("all eight one-tap destinations exist in the campus data, in the light copy too", () => {
  const want = ["Chotti Market", "CBSH", "College of Technology", "Tagore Bhawan", "Library", "Stadium", "Hospital", "Nagla"];
  assert.deepEqual([...geo.popular.map((p) => p.label)], want);
  const lite = TT.createGeo(liteCampus(D));
  assert.deepEqual([...lite.popular.map((p) => p.label)], want);
  assert.equal(lite.places.length, geo.places.length);
});
test("the two small map files hold exactly the light copy", () => {
  const wire = (v) => JSON.parse(JSON.stringify(v)), L = wire(liteCampus(D)), { core, blocks } = wire(packCampus(D)), C = unpackCampus(core);
  for (const f of blocks) for (let i = 2; i < f.length; i++) f[i] += f[i - 2];
  const plain = (b) => !b.n && b.t === "b";
  assert.deepEqual(C.graph, L.graph);
  assert.deepEqual([C.roads, C.areas, C.water, C.pois, C.meta], [L.roads, L.areas, L.water, L.pois, L.meta]);
  assert.deepEqual(C.buildings, L.buildings.filter((b) => !plain(b)));
  assert.deepEqual(blocks, L.buildings.filter(plain).map((b) => b.r[0]));
});
test("road distance is at least the straight line, symmetric, and finite in the core", () => {
  const P = geo.popular;
  for (const a of P) for (const b of P) {
    const d = geo.distancesFrom(a.x, a.z)(b.x, b.z), e = geo.distancesFrom(b.x, b.z)(a.x, a.z);
    assert.ok(d >= Math.hypot(a.x - b.x, a.z - b.z) - 1e-6 && Number.isFinite(d), `${a.label} to ${b.label}: ${d}`);
    if (a.kind === "hostel" && b.kind === "hostel") assert.ok(Math.abs(d - e) < 400);
  }
});
test("secret Supabase keys are refused", () => {
  const jwt = (role) => "x." + Buffer.from(JSON.stringify({ role })).toString("base64url") + ".y";
  { const f = isSecretKey; assert.equal(f(jwt("service_role")), true); assert.equal(f("sb_secret_1"), true); assert.equal(f(jwt("anon")), false); assert.equal(f("sb_publishable_1"), false); }
});
test("the way follows roads a tuk-tuk can use, from place to place", () => {
  const P = geo.popular;
  for (const a of P) for (const b of P) {
    if (a === b) continue;
    const w = geo.route(a.x, a.z, b.x, b.z), straight = Math.hypot(a.x - b.x, a.z - b.z), n = w.p.length;
    let sum = 0; for (let i = 2; i < n; i += 2) sum += Math.hypot(w.p[i] - w.p[i - 2], w.p[i + 1] - w.p[i - 1]);
    assert.ok(n > 4 && Math.abs(sum - w.m) < 2, `${a.label} to ${b.label}: ${sum} and ${w.m}`);
    assert.ok(w.m < straight * 4 + 400, `${a.label} to ${b.label} is no detour`);
    for (let i = 0; i < n; i += 2) assert.ok(geo.nearestRoad(w.p[i], w.p[i + 1], 5, true), "on a road");
  }
  assert.equal(TT.etaMin(1260, 0), 5);
});
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
test("the published page has no made-up rides, no public channel, and the 3D campus neither", () => {
  assert.doesNotMatch(read("campus/tuktuk/index.html"), /<script src="rideFake/); assert.doesNotMatch(read("campus/app/index.html"), /rideFake/); assert.doesNotMatch(read("tools/make_site.mjs"), /fake|preview/i);
  for (const f of ["campus/index.html", "GBPUAT-Campus-3D.html", ...["index.html", "uiOverlay.js", "rideStudent.js", "rideDriver.js"].map((x) => "campus/tuktuk/" + x)]) assert.doesNotMatch(read(f), /tuktuk:live|students:waiting|createSync/, f);
});
test("made-up rides start only on this computer and only when asked for", () => {
  const run = (hostname, search) => { const b = { URLSearchParams, location: { hostname, search, hash: "#student" }, navigator: {}, localStorage: { getItem: () => null, setItem() {} }, BroadcastChannel: class { postMessage() {} }, setInterval() {}, setTimeout() {}, clearInterval, Math, Date, JSON }; b.window = b; vm.createContext(b); vm.runInContext(read("campus/tuktuk/rideFake.js"), b); return !!(b.TukTuk && b.TukTuk.rides); };
  assert.equal(run("localhost", "?fake"), true); assert.equal(run("localhost", ""), false); assert.equal(run("pantnagar-io.github.io", "?fake"), false); assert.equal(run("localhost.example.org", "?fake"), false);
});
test("old links keep working", () => {
  const b = { location: { hash: "" }, navigator: { userAgent: "" }, URLSearchParams }; b.window = b; vm.createContext(b); vm.runInContext(read("campus/tuktuk/uiOverlay.js"), b); const h = (s) => JSON.parse(JSON.stringify(b.TukTuk.parseHash(s)));
  assert.deepEqual(h("#student"), { role: "student", auto: "" }); assert.deepEqual(h("#student?demo"), { role: "student", auto: "" }); assert.deepEqual(h("#driver?auto=uk06%20TA%201234"), { role: "driver", auto: "UK06 TA 1234" }); assert.equal(h("#home"), null);
});

test("outside the campus only when the phone is sure enough", () => {
  assert.equal(geo.outside(29.02, 79.49, 10), false); assert.equal(geo.outside(28.6139, 77.209, 20), true); assert.equal(geo.outside(29.06, 79.49, 10), true);
  assert.equal(geo.outside(29.06, 79.49, 5000), false, "a rough position just beyond the edge says nothing"); assert.equal(geo.inside(29.06, 79.49), false);
});
