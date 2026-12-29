// Checks who gets into the Campus App: the age for an account, and what opens without one. node --test tools/entry.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../campus/app"), text = (f) => fs.readFileSync(path.join(dir, f), "utf8");
const box = {}; box.window = box; vm.createContext(box); vm.runInContext(text("entry.js"), box);
const A = box.CampusApp, plain = (v) => JSON.parse(JSON.stringify(v));
// Every screen in the app, by the name it has in `S`.
const screens = new Set(fs.readdirSync(dir).filter((f) => f.endsWith(".js")).flatMap((f) => [...text(f).matchAll(/\bS(?:\.(\w+)|\["([\w/]+)"\]) = /g)].map((m) => m[1] || m[2])));
const S = Object.fromEntries([...screens].map((k) => [k, () => {}])), may = (h) => A.guestMay(h, S);

test("age: 18 counts from the month after the birthday month", () => {
  const on = (s) => new Date(s + "T12:00:00"), adult = (m, y, d) => A.isAdult(m, y, on(d));
  assert.equal(adult(12, 2008, "2026-12-01"), false, "in the birthday month the day is not known");
  assert.equal(adult(12, 2008, "2026-12-31"), false, "also on its last day");
  assert.equal(adult(12, 2008, "2027-01-01"), true, "from the next month, over the new year");
  assert.equal(adult(11, 2008, "2026-12-01"), true); assert.equal(adult(1, 2009, "2026-12-31"), false);
  assert.equal(adult(1, 2009, "2027-01-31"), false); assert.equal(adult(1, 2009, "2027-02-01"), true);
  assert.equal(adult(2, 2008, "2026-02-28"), false); assert.equal(adult(2, 2008, "2026-03-01"), true, "a leap day changes nothing");
  assert.equal(adult(6, 1950, "2026-12-28"), true); assert.equal(adult(6, 2020, "2026-12-28"), false);
});
test("age: what was typed is read with care, and a wrong answer is not taken for a young one", () => {
  const now = new Date("2026-12-28T12:00:00"), read = (m, y) => plain(A.readAge({ born_month: m, born_year: y }, now));
  assert.deepEqual(read("11", "2008"), { adult: true }); assert.deepEqual(read("12", "2008"), { adult: false }); assert.deepEqual(read("5", " १९९० "), { adult: true }, "Hindi digits");
  for (const m of ["", undefined, "0", "13", "x"]) assert.deepEqual(read(m, "1990"), { wrong: "month" });
  for (const y of ["", undefined, "90", "1899", "2027", "20066", "-1990", "19.9", "abcd"]) assert.deepEqual(read("5", y), { wrong: "year" }, String(y));
  assert.deepEqual(plain(A.readAge({ born_month: "12", born_year: "2026" }, new Date("2026-11-30T12:00:00"))), { wrong: "year" }, "not born yet");
});
test("the words about the age say the same things in both languages", () => {
  const { en, hi } = A.AGE_SAY; assert.deepEqual(Object.keys(en).sort(), Object.keys(hi).sort()); assert.equal(en.months.length, 12); assert.equal(hi.months.length, 12);
  for (const t of [en, hi]) { assert.equal(t.deal.length, 3); assert.match(t.tick, /terms\.html.*privacy\.html/); assert.match(t.why, /18/); assert.match(t.call, /112.*1098/); assert.ok(t.wrong.month && t.wrong.year); }
});
test("asking everybody once is switched off, and cannot be switched on without the day on which accounts close", () => {
  assert.equal(A.ageOnce(), false); assert.equal(A.ageOnce({ on: true, closes: "" }), false); assert.equal(A.ageOnce({ on: false, closes: "2027-04-30" }), false); assert.equal(A.ageOnce({ on: true, closes: "2027-04-30" }), true);
});

test("guests: exactly these screens open without a login", () => {
  assert.ok(screens.size > 90, "the screens were found"); for (const k of A.OPEN) assert.ok(screens.has(k), k + " is a screen");
  const open = ["#guest", "#help", "#safety", "#about", "#exams", "#fees", "#papers", "#study", "#library", "#hostels", "#hostels/tagore", "#colleges", "#colleges/cot?d=physics", "#sky", "#sun", "#old", "#campus", "#tag?i=T-1234", "#share", "#share?l=en",
    "#learn", "#learn/TME322", "#learn/class?k=food&y=3", "#learn/read?c=AFTN311&t=0,1", "#learn/topic?c=X&t=0,0", "#learn/cards?c=X", "#learn/card?c=X", "#learn/test?c=X", "#learn/paper?c=X", "#learn/more?c=X", "#learn/studio", "#learn/edit?c=X", "#learn/add?c=X"];
  for (const h of open) assert.equal(may(h), true, h);
  assert.deepEqual([...screens].filter((k) => may("#" + k)).sort(), [...A.OPEN].sort(), "no other screen, and no screen that is added later by accident");
});
test("guests: people, chats, groups, market, shops, Discussions, papers from classmates and the team's screens stay closed", () => {
  for (const h of ["", "#", "#home", "#join", "#join/student", "#join?login", "#driver", "#me", "#me/edit", "#people", "#people/x", "#person/x", "#chats", "#chats/x", "#groups", "#groups/x", "#circles", "#market", "#market/new", "#market/x", "#market/open?t=x", "#wanted", "#shops", "#shop/x", "#dish/x", "#talk", "#talk/new", "#talk/x", "#photos", "#reels", "#videos",
    "#learn/give", "#learn/give?k=paper", "#learn/open?c=X&i=1", "#learn/check?c=X", "#learn/give/x", "#feedback", "#survey/x", "#news", "#id", "#ids", "#dashboard", "#team", "#teamchat", "#reports", "#report", "#asks", "#find", "#backup", "#nothing", "#guest/x", "#help/x", "#constructor"]) assert.equal(may(h), false, h || "(empty)");
});

// The app's own requests, with a pretend server.
const UID = "00000000-0000-4000-8000-000000000001", SAID = "pantnagar-app:v1:said-yes";
const phone = ({ session = false, ready = false, noTable = false } = {}) => {
  const m = new Map(), sent = [], say = (v, status = 200) => ({ ok: status < 400, status, json: async () => v, text: async () => JSON.stringify(v) });
  if (session) m.set("pantnagar-app:v1:session", JSON.stringify({ access: "t", refresh: "r", until: Date.now() + 9e6, uid: UID, email: "" }));
  const fetch = async (url, o = {}) => {
    if (url.endsWith("config.json")) return say({ supabaseUrl: "https://example.supabase.co", supabaseAnonKey: "k" });
    sent.push(`${o.method || "GET"} ${url.replace("https://example.supabase.co", "")} ${o.body || ""}`);
    if (/rpc\/agree|my_agreement/.test(url)) return noTable ? say({ code: "PGRST202", message: "no function" }, 404) : say(/my_/.test(url) ? p2.TERMS : null);
    if (/said_adult/.test(url)) return say(false);
    if (/signup|grant_type/.test(url)) return say({ access_token: "a", refresh_token: "r", expires_in: 3600, user: { id: UID, email: "" } });
    if (/settings/.test(url)) return say({ external: { google: true, email: true }, mailer_autoconfirm: true });
    if (/object\/list/.test(url)) return say([]);
    if (/profiles/.test(url)) return say([{ id: UID, ready, name: "Asha" }]);
    return say(null);
  };
  const w = { location: { protocol: "https:", href: "https://example.org/app/", search: "", hash: "" }, history: { replaceState() {} }, localStorage: { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }, fetch, Blob, URL, URLSearchParams, TextEncoder, btoa, atob, crypto: globalThis.crypto, navigator: {}, console, setTimeout, clearTimeout };
  w.window = w; vm.createContext(w); for (const f of ["logic.js", "who.js", "entry.js", "cloud.js"]) vm.runInContext(text(f), w);
  const p2 = w.CampusApp; return { A: p2, C: p2.cloud, sent, m, w };
};
const asha = { name: "Asha Rani", email: "9876543210", password: "482913", who: { college: "X", year: "1" } };

test("no account is made, and Google is not opened, before the age was said", async () => {
  const p = phone(); await assert.rejects(p.C.join(asha), /age first/); await assert.rejects(p.C.signIn(), /age first/); assert.deepEqual(p.sent, []); assert.equal(p.w.location.href, "https://example.org/app/");
  p.C.sayYes(true); p.C.sayYes(false); await assert.rejects(p.C.join(asha), /age first/, "a second answer counts");
  p.C.sayYes(true); await p.C.signIn(); assert.match(p.w.location.href, /provider=google/);
});
test("only \"18 or older\" and the yes to the terms are kept and sent, for this account and nobody after it", async () => {
  const p = phone(); p.C.sayYes(true); await p.C.join({ ...asha, born_month: "5", born_year: "1997" });
  assert.equal(p.sent.filter((x) => x === `POST /rest/v1/rpc/agree {"version":"${p.A.TERMS}","adult":true}`).length, 1, "nothing but the two facts"); assert.doesNotMatch([...p.sent, ...p.m.values()].join("\n"), /1997|born/);
  assert.deepEqual(JSON.parse(p.m.get(SAID)), { who: UID, version: p.A.TERMS, kept: true }); assert.equal(p.C.saidYes(), true);
  p.C.forget(); assert.equal(p.C.saidYes(), false); assert.equal(p.m.has(SAID), false); await assert.rejects(p.C.join(asha), /age first/);
  // Said, then logged in to an account that is there already: the answer may have been somebody else's.
  p.C.sayYes(true); await p.C.enter("9876543210", "482913"); assert.equal(p.C.saidYes(), false);
  // Said, then left without an account: gone when the app opens again.
  const q = phone(); q.C.sayYes(true); await q.C.start({}); assert.equal(q.C.saidYes(), false);
});
test("a database without the new table keeps nobody out, and gets the answer later", async () => {
  const p = phone({ noTable: true }); p.C.sayYes(true); await p.C.join(asha); assert.ok(p.C.session); assert.equal(p.C.saidYes(), true); assert.equal(JSON.parse(p.m.get(SAID)).kept, false);
  p.sent.length = 0; await p.C.start({}); assert.ok(p.sent.some((x) => /rpc\/agree/.test(x)), "tried again");
});
test("people who already have an account are not asked while the switch is off", async () => {
  const p = phone({ session: true, ready: true }); await p.C.start({}); assert.ok(!p.C.askAge); assert.ok(!p.sent.some((x) => /adult/.test(x)));
  Object.assign(p.A.AGE_ONCE, { on: true, closes: "2027-04-30" }); await p.C.start({}); assert.equal(p.C.askAge, true); await p.C.sayYes(true); assert.equal(p.C.askAge, false); assert.ok(p.sent.some((x) => /rpc\/agree/.test(x)));
});
test("too young: only an account that is still empty is deleted", async () => {
  const empty = phone({ session: true }); assert.equal(await empty.C.dropEmpty(), true); assert.ok(empty.sent.some((x) => /delete_me/.test(x))); assert.equal(empty.C.session, null);
  const used = phone({ session: true, ready: true }); assert.equal(await used.C.dropEmpty(), false); assert.ok(!used.sent.some((x) => /delete_me|DELETE/.test(x))); assert.ok(used.C.session);
});
test("without a login nothing reaches the server but the question which ways to log in there are", async () => {
  const p = phone(), skip = ["join", "enter", "signIn", "start"]; let n = 0;
  for (const [k, f] of Object.entries(p.C)) if (typeof f === "function" && !skip.includes(k)) { n++; try { await f("x", "x", "x", "x"); } catch { /* signed out */ } }
  assert.ok(n > 60, "all of cloud.js was tried"); assert.deepEqual(p.sent, []);
  await p.C.start({}); assert.deepEqual(p.sent, ["GET /auth/v1/settings "]);
  // Under 18 there is no way in, also not with somebody's permission.
  for (const f of ["entry.js", "who.js", "cloudui.js"]) assert.doesNotMatch(text(f), /guardian|अभिभावक/);
  assert.equal([...text("cloudui.js").matchAll(/C\.signIn\(/g)].length, 1, "one way to Google, behind the question");
});

test("a Google login that lands at the first address is handed on to the app that began it", () => {
  const w = { location: { protocol: "https:", href: "", search: "" }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, URL, URLSearchParams, crypto: globalThis.crypto };
  w.window = w; vm.createContext(w); for (const f of ["logic.js", "who.js", "entry.js", "cloud.js"]) vm.runInContext(text(f), w);
  const on = w.CampusApp.handOn, first = "https://teerthasrirathod.github.io/gbpuat-pantnagar-digital-twin/app/", next = "https://pantnagar-io.github.io/Campus-App/app/";
  assert.equal(on(first + "?code=a%2Bb#x", ""), next + "?code=a%2Bb"); assert.equal(on(first + "?error=access_denied", ""), next + "?error=access_denied");
  assert.equal(on(first + "?code=ab", "secret"), "", "it began here"); assert.equal(on(first, ""), ""); assert.equal(on(next + "?code=ab", ""), "", "never in a circle");
});

test("private messages: registering, the Safety page and the privacy policy say the same, in English and Hindi", () => {
  const say = "The team's screens do not show private messages. They are opened only for a report, a fault or the law.", policy = fs.readFileSync(path.join(dir, "../legal/privacy.html"), "utf8");
  for (const [where, t] of [["entry.js", A.AGE_SAY.en.deal[1][1]], ["safety.js", text("safety.js")], ["privacy.html", policy]]) assert.ok(t.includes(say), where);
  assert.match(A.AGE_SAY.hi.deal[1][1], /निजी संदेश नहीं दिखते.*शिकायत, खराबी या कानून/); assert.doesNotMatch(policy, /cannot read private messages/i);
});
