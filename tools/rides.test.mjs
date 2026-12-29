// Checks campus/tuktuk/rides.js without a browser and without the internet: node --test tools/rides.test.mjs
// The server here answers what each test tells it to. The real database is tested in tools/db/rides.test.mjs.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const code = fs.readFileSync(new URL("../campus/tuktuk/rides.js", import.meta.url), "utf8"), KEY = "pantnagar-app:v1:session";
const HOUR = 3600e3, T0 = Date.parse("2026-12-30T04:30:00Z");

/* A phone: its own clock (`skew` ms wrong), storage, page and timers that run only when the test says so. `answer(name, args, token)` is the server:
   it gives { status, body }, or throws for "no internet". */
function phone({ skew = 0, session = {}, server } = {}) {
  const p = { t: T0, calls: [], timers: [], says: [], on: {}, page: { visibilityState: "visible" }, data: new Map(), n: 0 };
  if (session) p.data.set(KEY, JSON.stringify({ access: "token-1", refresh: "refresh-1", until: T0 + skew + HOUR, uid: "me", email: "", ...session }));
  p.state = { ride: null }; p.duty = { duty: false, phone: null, offer: null, ride: null };
  p.answer = server || ((name) => ({ status: 200, body: name === "mine" ? p.state : name === "here" ? p.duty : null }));
  const box = { console, URL, AbortController, Math, Date, JSON, Promise, Uint8Array, crypto: globalThis.crypto };
  box.window = box; vm.createContext(box); vm.runInContext(code, box);
  p.rides = box.TukTuk.createRides({
    settings: { url: "https://x.supabase.co", key: "public" }, now: () => p.t + skew, page: p.page, on: (what, fn) => { p.on[what] = fn; },
    store: { getItem: (k) => p.data.get(k) ?? null, setItem: (k, v) => p.data.set(k, v) },
    setTimeout: (fn, ms) => { const x = { fn, at: p.t + ms, id: ++p.n }; p.timers.push(x); return x.id; }, clearTimeout: (id) => { p.timers = p.timers.filter((x) => x.id !== id); },
    fetch: async (url, o) => {
      const name = url.replace(/^.*\/(ride_)?/, "").replace(/\?.*/, ""), args = typeof o.body === "string" ? JSON.parse(o.body) : { photo: o.body }, token = o.headers.Authorization.slice(7); p.calls.push({ name, args, token, t: p.t, url, method: o.method });
      const r = await new Promise((ok, no) => { o.signal?.addEventListener("abort", () => no(new Error("aborted"))); Promise.resolve().then(() => p.answer(name, args, token)).then(ok, no); });
      const body = r.body && !Array.isArray(r.body) && r.status === 200 && ["mine", "here", "ask", "cancel", "answer", "duty", "start", "end", "history", "arrived"].includes(name) && !r.body.error ? { now: new Date(p.t).toISOString(), ...r.body } : r.body;
      return { ok: r.status < 300, status: r.status, text: async () => (typeof body === "string" ? body : body == null ? "" : JSON.stringify(body)) };
    },
  });
  p.settle = async () => { for (let i = 0; i < 60; i++) await null; await new Promise((ok) => setImmediate(ok)); for (let i = 0; i < 60; i++) await null; };
  p.pass = async (s) => { const end = p.t + s * 1000; await p.settle(); for (;;) { const x = p.timers.filter((y) => y.at <= end).sort((a, b) => a.at - b.at)[0]; if (!x) break; p.timers = p.timers.filter((y) => y !== x); p.t = Math.max(p.t, x.at); x.fn(); await p.settle(); } p.t = end; };
  p.count = (name) => p.calls.filter((c) => c.name === name).length;
  p.hear = (ride, info) => p.says.push(JSON.parse(JSON.stringify([ride ?? null, info])));
  return p;
}
const no = (message, status = 400) => ({ status, body: { code: "P0001", message } }), at = (ms = 0) => new Date(T0 + ms).toISOString();
const ride = (state, more = {}) => ({ id: "r1", state, asked_at: at(), ended_at: null, driver: null, ...more });
const offline = () => { throw new TypeError("Failed to fetch"); };

test("watch gives the state at once and then only changes, and stops", async () => {
  const p = phone(), stop = p.rides.watch(p.hear); await p.settle(); assert.deepEqual(p.says, [[null, { live: true, known: true }]]);
  await p.pass(65); assert.equal(p.says.length, 1); assert.equal(p.count("mine"), 3, "every 30 seconds when nothing happens");
  p.state = { ride: ride("searching") }; await p.pass(30); assert.equal(p.says.at(-1)[0].state, "searching"); const n = p.count("mine"); await p.pass(12); assert.equal(p.count("mine") - n, 4, "every 3 seconds while searching");
  const late = []; p.rides.watch((r) => late.push(r.state)); assert.deepEqual(late, ["searching"], "a second screen hears it at once");
  p.state = { ride: ride("done", { ended_at: at(1e5) }) }; await p.pass(4); assert.equal(p.says.at(-1)[0].state, "done"); stop();
  const q = phone(), end = q.rides.watch(q.hear); await q.settle(); end(); const k = q.calls.length; await q.pass(600); assert.equal(q.calls.length, k); assert.equal(q.timers.length, 0);
});
test("the internet goes and comes back", async () => {
  const p = phone(); p.state = { ride: ride("accepted") }; p.rides.watch(p.hear); await p.settle(); const good = p.answer; p.answer = offline; await p.pass(5);
  assert.deepEqual([p.says.at(-1)[0].state, p.says.at(-1)[1].live], ["accepted", false], "the last known state stays, marked"); let n = p.calls.length; await p.pass(120); assert.ok(p.calls.length - n <= 26, "not every second"); p.answer = good; n = p.t; await p.pass(5); assert.equal(p.says.at(-1)[1].live, true, "in a ride it is back within five seconds, also when the phone does not say so"); p.answer = offline; await p.pass(5);
  const idle = phone(); idle.rides.watch(idle.hear); await idle.settle(); idle.answer = offline; await idle.pass(30); n = idle.calls.length; await idle.pass(120); assert.ok(idle.calls.length - n <= 10, "seldom when nothing is going on");
  p.answer = good; p.state = { ride: ride("arrived") }; p.on.online(); await p.settle(); assert.deepEqual([p.says.at(-1)[0].state, p.says.at(-1)[1].live], ["arrived", true]);
  p.on.offline(); assert.equal(p.says.at(-1)[1].live, false);
  const q = phone({ server: offline }); q.rides.watch(q.hear); await q.settle(); assert.deepEqual(q.says, [[null, { live: false, known: false }]], "opened without internet");
});
test("in a ride a question that hangs is given up after six seconds, and the next one brings the ride back", async () => {
  const p = phone(); p.state = { ride: ride("riding") }; p.rides.watch(p.hear); await p.settle(); const good = p.answer; p.answer = () => new Promise(() => {}); await p.pass(15); assert.equal(p.says.at(-1)[1].live, false); p.answer = good; await p.pass(11); assert.equal(p.says.at(-1)[1].live, true); assert.ok(p.calls.every((c) => JSON.stringify(c.args) === "{}"));
});
test("a server that never answers counts as no internet after ten seconds", async () => {
  const p = phone({ server: () => new Promise(() => {}) }); let e; p.rides.quote({ from: {}, to: {} }).catch((x) => { e = x; }); await p.pass(25); assert.equal(e.code, "offline"); assert.match(e.say, /No internet/); assert.match(e.hi, /इंटरनेट/);
});
test("a lost answer is asked for once more; a code is not sent twice", async () => {
  let n = 0; const p = phone({ server: () => (++n === 1 ? offline() : { status: 200, body: { ride: ride("searching") } }) });
  const r = p.rides.ask({ from: {}, to: {}, people: 2 }); await p.pass(1); assert.equal((await r).state, "searching"); assert.equal(p.count("ask"), 2);
  const q = phone({ server: offline }), s = q.rides.start("r1", "1234").catch((e) => e.code); await q.pass(5); assert.equal(await s, "offline"); assert.equal(q.count("start"), 1);
});
test("a double tap is one request, and every screen hears its result", async () => {
  const p = phone(); p.rides.watch(p.hear); await p.settle(); p.answer = (name) => ({ status: 200, body: { ride: ride("searching") } });
  const [a, b] = await Promise.all([1, 2].map(() => p.rides.ask({ from: { lat: 1, lng: 2, name: "a" }, to: { lat: 3, lng: 4, name: "b" }, people: 2 }))); assert.equal(a.id, b.id); assert.equal(p.count("ask"), 1); assert.equal(p.says.at(-1)[0].state, "searching");
  assert.deepEqual(JSON.parse(JSON.stringify(p.calls.at(-1).args)), { a: { lat: 1, lng: 2, name: "a" }, b: { lat: 3, lng: 4, name: "b" }, heads: 2 });
});
test("an old answer that comes late does not bring back an old state", async () => {
  const p = phone(); p.rides.watch(p.hear); await p.settle(); let open; p.answer = (name) => (name === "mine" ? new Promise((ok) => { open = ok; }) : { status: 200, body: { now: at(60e3), ride: ride("searching") } });
  await p.pass(30); await p.rides.ask({ from: {}, to: {}, people: 1 }); open({ status: 200, body: { now: at(59e3), ride: null } }); await p.settle(); assert.equal(p.says.at(-1)[0].state, "searching");
});
test("times are right on a phone whose clock is wrong", async () => {
  for (const skew of [-3 * HOUR, 0, 26 * HOUR]) {
    const p = phone({ skew }); p.state = { ride: ride("searching", { asked_at: at(-30e3), driver: { name: "R", at: at(-5e3) } }) }; p.rides.watch(p.hear); await p.settle(); const r = p.says[0][0], now = T0 + skew;
    assert.equal(now - Date.parse(r.asked_at), 30e3); assert.equal(now - Date.parse(r.driver.at), 5e3); assert.equal(r.ended_at, null); await p.pass(10); assert.equal(p.says.length, 1, "and do not flicker");
  }
});
test("the login is renewed in time, once, and kept where the app keeps it", async () => {
  const p = phone({ session: { until: T0 + 30e3 } }); p.answer = (name) => (name === "token" ? { status: 200, body: { access_token: "token-2", refresh_token: "refresh-2", expires_in: 3600, user: { id: "me" } } } : { status: 200, body: { ride: null } });
  await Promise.all([p.rides.mine(), p.rides.history().catch(() => {}), p.rides.me()]); assert.equal(p.count("token"), 1); assert.deepEqual(JSON.parse(p.data.get(KEY)), { access: "token-2", refresh: "refresh-2", until: T0 + HOUR, uid: "me", email: "" });
  assert.ok(p.calls.filter((c) => c.name !== "token").every((c) => c.token === "token-2"));
});
test("the server says the login is too old although the phone's clock says it is good", async () => {
  const p = phone({ skew: -5 * HOUR }); p.answer = (name, a, token) => (name === "token" ? { status: 200, body: { access_token: "token-2", refresh_token: "r2", expires_in: 3600 } } : token === "token-2" ? { status: 200, body: { ride: null } } : { status: 401, body: { message: "JWT expired" } });
  assert.equal(await p.rides.mine(), null); assert.equal(p.count("token"), 1);
  const q = phone(); q.answer = (name, a, token) => { if (token === "app") return { status: 200, body: { ride: null } }; q.data.set(KEY, JSON.stringify({ access: "app", refresh: "x", until: T0 + HOUR, uid: "me" })); return { status: 401, body: null }; };
  assert.equal(await q.rides.mine(), null); assert.equal(q.count("token"), 0, "the app in another window was quicker");
});
test("a login that is over: said so, nothing kept on the screen, and the app's session is not touched", async () => {
  const p = phone(); p.state = { ride: ride("accepted") }; p.rides.watch(p.hear); await p.settle(); p.answer = (name) => (name === "token" ? { status: 400, body: { error_code: "refresh_token_not_found" } } : { status: 401, body: null });
  await p.pass(5); assert.deepEqual(p.says.at(-1), [null, { live: false, known: true }]); assert.ok(p.data.get(KEY)); await assert.rejects(p.rides.ask({ from: {}, to: {}, people: 1 }), { code: "login" });
  const q = phone({ session: null }); assert.equal(q.rides.signedIn(), false); await assert.rejects(q.rides.mine(), { code: "login", say: "Log in to the Campus App first." }); assert.equal(q.calls.length, 0);
});
test("somebody else logs in on this phone: nothing of the first person is shown to the second", async () => {
  const p = phone(); p.state = { ride: ride("accepted", { code: "4321" }) }; p.rides.watch(p.hear); await p.settle(); let open; p.answer = () => new Promise((ok) => { open = ok; }); await p.pass(4);
  p.data.set(KEY, JSON.stringify({ access: "b", refresh: "b", until: T0 + HOUR, uid: "other" })); open({ status: 200, body: { ride: ride("accepted", { code: "4321" }) } }); await p.settle(); assert.deepEqual(p.says.at(-1), [null, { live: false, known: true }]);
  const late = []; p.rides.watch((r) => late.push(r)); assert.deepEqual(late, []);
});
test("what the database refuses is said in words, in two languages", async () => {
  for (const c of ["blocked", "busy", "gone", "not_driver", "adult", "terms", "profile", "place", "closed", "slow", "riding", "on_duty", "papers"]) { const p = phone({ server: () => no("ride:" + c) }), e = await p.rides.apply({ name: "a", tag: "b", papers: { licence: "me/a.jpg", registration: "me/b.jpg", insurance: "me/c.jpg" } }).catch((x) => x); assert.equal(e.code, c); assert.ok(e.say.length > 10 && /[ऀ-ॿ]/.test(e.hi), c); }
  for (const [r, c] of [[{ status: 404, body: { code: "PGRST202", message: "no function" } }, "failed"], [no("ride:login", 403), "login"], [{ status: 503, body: "<html>" }, "offline"], [{ status: 200, body: "<html>" }, "offline"], [{ status: 429, body: null }, "offline"]]) { const p = phone({ server: () => r }); let e; p.rides.me().catch((x) => { e = x; }); await p.pass(2); assert.equal(e.code, c); }
  const p = phone(); p.answer = () => ({ status: 200, body: { error: "wrong_code", left: 3 } }); let e = await p.rides.start("r1", "१२ ३४").catch((x) => x); assert.deepEqual([e.code, e.left], ["wrong_code", 3]); assert.equal(p.calls[0].args.code, "1234", "digits of Hindi keyboards");
  p.answer = () => ({ status: 200, body: { error: "locked", wait: 41 } }); e = await p.rides.start("r1", "1").catch((x) => x); assert.deepEqual([e.code, e.wait], ["locked", 41]);
});

test("a driver's position goes out on duty, every 8 seconds, every 5 during a ride", async () => {
  const p = phone(), here = { lat: 29.02, lng: 79.49, heading: 10, speed: 2 }; p.rides.watchDriver(p.hear); await p.settle(); await p.rides.here(here); assert.ok(p.calls.every((c) => !("lat" in c.args)), "off duty nothing leaves the phone");
  p.duty = { ...p.duty, duty: true, phone: "x" }; p.answer = (name) => ({ status: 200, body: p.duty }); await p.rides.duty(true, "x"); await p.settle(); assert.equal(p.calls.at(-1).args.lat, 29.02);
  let n = p.calls.length; for (let i = 0; i < 40; i++) { await p.pass(1); p.rides.here(here); await p.settle(); } assert.equal(p.calls.length - n, 5); assert.ok(p.calls.slice(n).every((c) => c.args.lat === 29.02));
  p.duty = { ...p.duty, ride: ride("riding") }; await p.pass(8); n = p.calls.length; await p.pass(20); assert.equal(p.calls.length - n, 4);
  assert.equal(p.says.at(-1)[0].ride.state, "riding");
});
test("nothing is sent while the page is not on the screen, and the state comes back at once with it", async () => {
  const p = phone(); p.duty = { ...p.duty, duty: true }; p.rides.watchDriver(p.hear); await p.settle(); await p.rides.here({ lat: 29.02, lng: 79.49 }); assert.equal(p.calls.at(-1).args.lat, 29.02);
  p.page.visibilityState = "hidden"; p.on.visibilitychange(); const n = p.calls.length; await p.pass(300); await p.rides.here({ lat: 29.03, lng: 79.49 }); assert.equal(p.calls.length, n);
  p.duty = { ...p.duty, offer: { id: "o1", left: 12 } }; p.page.visibilityState = "visible"; p.on.visibilitychange(); await p.settle(); assert.equal(p.says.at(-1)[0].offer.id, "o1"); assert.ok(!("lat" in p.calls.at(-1).args), "not where the driver was five minutes ago");
});
test("a phone that stands still counts for ten minutes, broken positions never", async () => {
  const p = phone(); p.duty = { ...p.duty, duty: true }; p.rides.watchDriver(p.hear); await p.settle(); for (const bad of [null, {}, { lat: "29", lng: 79 }, { lat: NaN, lng: 79 }, { lat: 100, lng: 79 }]) await p.rides.here(bad); assert.ok(p.calls.every((c) => !("lat" in c.args)));
  await p.rides.here({ lat: 29.02, lng: 79.49, heading: null, speed: null }); await p.pass(590); assert.equal(p.calls.at(-1).args.lat, 29.02); await p.pass(20); assert.ok(!("lat" in p.calls.at(-1).args));
});
test("a driver who leaves the campus: the server hears it once at once, and never where they are", async () => {
  const p = phone(); p.duty = { ...p.duty, duty: true }; p.rides.watchDriver(p.hear); await p.settle(); await p.rides.here({ lat: 29.02, lng: 79.49 }); let n = p.calls.length;
  await p.rides.away(); assert.equal(p.calls.length, n + 1); assert.deepEqual([p.calls.at(-1).args.lat, p.calls.at(-1).args.lng], [0, 0]); n = p.calls.length; for (let i = 0; i < 16; i++) { await p.pass(1); await p.rides.away(); } assert.equal(p.calls.length - n, 2); assert.ok(p.calls.slice(n).every((c) => c.args.lat === 0), "the old place is not sent again");
  await p.rides.here({ lat: 29.03, lng: 79.49 }); assert.equal(p.calls.at(-1).args.lat, 29.03, "back on the campus: at once");
});
test("here() works without a watching screen and never fails", async () => {
  const p = phone(); p.duty = { ...p.duty, duty: true }; for (let i = 0; i < 30; i++) { await p.rides.here({ lat: 29.02, lng: 79.49 }); await p.pass(1); } assert.equal(p.calls.filter((c) => c.args.lat).length, 4);
  const q = phone({ server: offline }); await q.rides.here({ lat: 29.02, lng: 79.49 }); await q.pass(9); await q.rides.here({ lat: 29.02, lng: 79.49 }); assert.equal(q.calls.length, 2);
});
test("cancel and end tell the side they belong to", async () => {
  const p = phone(); p.answer = (name) => ({ status: 200, body: name === "cancel" ? { ride: ride("cancelled") } : name === "end" ? { ...p.duty, duty: true, ride: ride("done") } : name === "mine" ? p.state : p.duty });
  assert.equal((await p.rides.cancel("r1", "x".repeat(99))).state, "cancelled"); assert.equal(p.calls[0].args.reason.length, 60); assert.equal((await p.rides.end("r1")).state, "done");
});
test("today gives a driver's rides, in the phone's own time", async () => {
  const p = phone({ skew: HOUR }); p.answer = () => ({ status: 200, body: { now: at(), rides: [ride("done", { ended_at: at(-60e3) })] } }); const { rides } = await p.rides.today(); assert.equal(rides.length, 1); assert.equal(Date.parse(rides[0].ended_at), T0 + HOUR - 60e3);
});
test("a secret key in the settings is never used", async () => {
  const jwt = (role) => `a.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.c`;
  for (const [key, ok] of [["sb_publishable_x", true], [jwt("anon"), true], ["sb_secret_x", false], [jwt("service_role"), false]]) {
    const box = { console, URL, AbortController, atob, TUKTUK_CONFIG: { supabaseUrl: "https://x.supabase.co", supabaseAnonKey: key } }; box.window = box; vm.createContext(box); vm.runInContext(code, box); let n = 0;
    const r = box.TukTuk.createRides({ on() {}, setTimeout: () => 0, clearTimeout() {}, store: { getItem: () => JSON.stringify({ access: "a", uid: "u", until: Date.now() + HOUR }) }, fetch: async () => { n++; return { status: 200, ok: true, text: async () => "true" }; } });
    await r.allowed().catch((e) => assert.equal(e.code, "failed")); assert.equal(n, ok ? 1 : 0, key);
  }
});
test("a screen that breaks does not stop the others", async () => {
  const p = phone(), log = console.error; console.error = () => {}; try { p.rides.watch(() => { throw new Error("broken screen"); }); p.rides.watch(p.hear); await p.settle(); assert.equal(p.says.length, 1); } finally { console.error = log; }
});
test("a driver's three papers: none may be missing, a second try sends only the rest, old ones go", async () => {
  const p = phone(), papers = { licence: "photo one", registration: "photo two" }, blob = (x) => ({ size: 9, x }); for (const k in papers) papers[k] = blob(k);
  assert.equal((await p.rides.apply({ name: "Ramesh", tag: "UK06", papers }).catch((e) => e)).code, "papers"); assert.equal(p.calls.length, 0, "nothing is sent before all three are there");
  papers.insurance = blob("insurance"); let n = 0; p.answer = () => (++n === 2 ? offline() : { status: 200, body: {} }); assert.equal((await p.rides.apply({ name: "Ramesh", tag: "UK06", papers }).catch((e) => e)).code, "offline"); assert.match(papers.licence, /^me\/[0-9a-z]{15}\.jpg$/); assert.equal(typeof papers.registration, "object");
  p.calls.length = 0; p.answer = (name) => ({ status: 200, body: name === "apply" ? { state: "waiting" } : name === "driver_papers" && p.calls.at(-1).method === "POST" ? [{ name: "old.jpg" }, { name: papers.licence.slice(3) }] : {} });
  assert.equal((await p.rides.apply({ name: "Ramesh", tag: "UK06", papers })).state, "waiting"); const sent = p.calls.filter((c) => c.args.photo); assert.deepEqual(sent.map((c) => c.args.photo.x), ["registration", "insurance"]); assert.ok(sent.every((c) => /\/storage\/v1\/object\/driver_papers\/me\/[0-9a-z]+\.jpg$/.test(c.url)));
  const a = p.calls.find((c) => c.name === "apply").args; assert.deepEqual([a.licence, a.registration, a.insurance], [papers.licence, papers.registration, papers.insurance]); assert.deepEqual(p.calls.at(-1).args.prefixes, ["me/old.jpg"]); assert.equal(p.calls.at(-1).method, "DELETE");
  p.calls.length = 0; await p.rides.decide("d", "ok", "", papers); assert.equal(p.calls.length, 1); await p.rides.decide("d", "no", "blurred", papers); assert.deepEqual(p.calls.at(-1).args.prefixes, [papers.licence, papers.registration, papers.insurance]);
});
test("everything the contract names is there", () => {
  const p = phone(); for (const f of "signedIn adult quote nearby ask mine watch cancel rate report history me apply duty here watchDriver answer arrived start end today open allowed setOpen testers setTester drivers decide reports closeReport paper remind".split(" ")) assert.equal(typeof p.rides[f], "function", f);
  assert.ok(!/document\.(create|query|getEl)|innerHTML/.test(code)); assert.ok(!/fare|price/i.test(code), "the app knows no fare");
});
