// Bugs that were there once: bad internet, and two people on one phone. node --test tools/badnet.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../campus/app"), text = (f) => fs.readFileSync(path.join(dir, f), "utf8");
const K = "pantnagar-app:v1:", UID = "00000000-0000-4000-8000-000000000001", tick = () => new Promise((r) => setTimeout(r, 5)), plain = (v) => JSON.parse(JSON.stringify(v));
class Store { getItem(k) { return Object.hasOwn(this, k) ? this[k] : null; } setItem(k, v) { this[k] = String(v); } removeItem(k) { delete this[k]; } }

// A pretend phone and server. `net.down`: which addresses get no answer. `later`: what waits for a timer.
const phone = ({ session = true, files = [], dom = {} } = {}) => {
  const store = new Store(), net = { down: null, sent: [] }, later = [], say = (v) => ({ ok: true, status: 200, json: async () => v, text: async () => JSON.stringify(v) });
  if (session) store.setItem(K + "session", JSON.stringify({ access: "t", refresh: "r", until: Date.now() + 9e6, uid: UID, email: "" }));
  const fetch = async (url, o = {}) => {
    if (net.down && net.down.test(url)) throw new TypeError("Failed to fetch");
    if (url.endsWith("config.json")) return say({ supabaseUrl: "https://example.supabase.co", supabaseAnonKey: "k" });
    net.sent.push([url.replace("https://example.supabase.co", ""), o.body ? JSON.parse(o.body) : null]);
    if (/signup|grant_type/.test(url)) return say({ access_token: "a", refresh_token: "r", expires_in: 3600, user: { id: UID, email: "" } });
    if (/settings/.test(url)) return say({ external: { google: true, email: true }, mailer_autoconfirm: true });
    if (/profiles/.test(url)) return say([{ id: UID, ...JSON.parse(o.body) }]);
    return say(null);
  };
  const w = { location: { protocol: "https:", href: "https://example.org/app/", search: "", hash: "" }, history: { replaceState() {} }, localStorage: store, fetch, Blob, URL, URLSearchParams, TextEncoder, btoa, atob, crypto: globalThis.crypto, navigator: { onLine: true }, console, setTimeout: (f, ms) => later.push([f, ms]), clearTimeout() {}, setInterval() {}, clearInterval() {}, addEventListener() {}, ...dom };
  w.window = w; vm.createContext(w); for (const f of ["logic.js", "who.js", "entry.js", "cloud.js", ...files]) vm.runInContext(text(f), w);
  return { A: w.CampusApp, C: w.CampusApp.cloud, store, net, later };
};
const asha = { name: "Asha Rani", email: "9876543210", password: "482913", who: { role: "student", degree: "B.Tech", department: "Civil Engineering", college: "College of Technology", year: "2nd year", seen_as: "private" } };

test("no internet right after opening is called no internet", async () => {
  const p = phone(); p.net.down = /./;
  await assert.rejects(p.C.offers({}), (e) => e.offline === true && /^No internet/.test(p.C.say(e)));
  p.net.down = null; assert.deepEqual(plain(await p.C.chatList()), [], "and it works again by itself");
});
test("a message that was waiting goes out later when the app was opened without internet", async () => {
  const p = phone({ files: ["chat.js"], dom: { document: { hidden: false, addEventListener() {} } } }), box = () => JSON.parse(p.store.getItem(K + "outbox")).list;
  p.store.setItem(K + "outbox", JSON.stringify({ uid: UID, list: [{ nonce: "n1", k: "p.x", body: "written in the bus", at: 1 }] }));
  p.net.down = /./; await p.A.flush(); assert.equal(box().length, 1); assert.ok(!box()[0].fail, "not given up"); const again = p.later.find(([f]) => f === p.A.flush); assert.ok(again, "tried again later");
  p.net.down = null; await again[0](); assert.deepEqual(box(), []); assert.equal(p.net.sent.filter(([u]) => /chat_send/.test(u)).length, 1);
});

test("what one person was writing is gone when the next one logs in", async () => {
  const write = (s) => { s.setItem(K + "draft", '{"g.class":"half a message"}'); s.setItem(K + "draft-team", "a private worry"); s.setItem(K + "my-exams", '["TME109"]'); };
  const gone = (s, why) => { assert.deepEqual(Object.keys(s).filter((k) => k.startsWith(K + "draft")), [], why); assert.equal(s.getItem(K + "my-exams"), '["TME109"]', "what belongs to the phone stays"); };
  const a = phone(); write(a.store); await a.C.start({}); assert.equal(a.store.getItem(K + "draft-team"), "a private worry", "kept while the same person is logged in"); a.C.forget(); gone(a.store, "signed out or deleted");
  const b = phone({ session: false }); write(b.store); await b.C.start({}); gone(b.store, "left behind by an older version of the app");
});

test("answers given while registering are not asked again when the internet stops after the account is made", async () => {
  const p = phone({ session: false }); p.C.sayYes(true); p.net.down = /profiles/;
  await assert.rejects(p.C.join(asha), (e) => e.offline === true); assert.ok(p.C.session, "the account is there"); assert.deepEqual(plain(p.C.left), { name: "Asha Rani", ...asha.who });
  p.net.down = null; await p.C.saveProfile(p.C.left); assert.equal(p.C.left, null); assert.equal(p.C.profile.degree, "B.Tech");
  const q = phone({ session: false }); q.C.sayYes(true); q.net.down = /profiles/; await assert.rejects(q.C.join(asha)); q.C.forget(); assert.equal(q.C.left, null, "never for the next person");
});
test("\"Who are you?\" shows those answers, for students and for tuk-tuk drivers", async () => {
  const open = async (who) => {
    const S = {}, any = () => ({ querySelectorAll: () => [], querySelector: () => null, append() {}, onclick: null }), app = any(); let html = "", submit = null;
    const p = phone({ session: false, files: ["people.js", "cloudui.js"], dom: { document: { hidden: false, cookie: "", addEventListener() {} } } }), { A, C } = p;
    A.install = { bind() {} }; A.entryScreens = () => {}; C.push = { state: () => "none" };
    A.cloudScreens({ S, app, $: (s) => (/data-(deg|dept|dep|swap|out|del|switch)\]/.test(s) ? null : any()), page: (t, h) => { html = t + h; }, esc: String, ul: String, opts: () => "", icon: () => "", toast() {}, onForm: (f) => { submit = f; }, removeBtn() {}, local: () => [], inapp: false, chrome: () => "", go() {}, more: () => "" });
    C.sayYes(true); p.net.down = /profiles/; await assert.rejects(C.join({ ...asha, who })); p.net.down = null; S.me(); return { p, html, send: (v) => submit(v) };
  };
  const s = await open(asha.who); assert.match(s.html, /^Who are you\?/); assert.match(s.html, /name="name"[^>]*value="Asha Rani"/); assert.match(s.html, /value="B\.Tech" selected/); assert.match(s.html, /value="Civil Engineering" selected/); assert.match(s.html, /value="2nd year" checked/); assert.match(s.html, /value="private" checked/);
  const d = await open({ role: "driver", college: "Tuk-tuk driver", year: "Driver" }); assert.match(d.html, /value="Asha Rani"/); assert.doesNotMatch(d.html, /data-role=/, "a driver is not asked whether they study");
  assert.equal(d.send({ name: "Asha Rani" }), ""); await tick(); assert.deepEqual(d.p.net.sent.at(-1)[1], { name: "Asha Rani", role: "driver", college: "Tuk-tuk driver", year: "Driver", ready: true });
});
