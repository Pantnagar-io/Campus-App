// Somebody leaves a screen before its answer comes. That must not break anything, and a failed saving must still be said.
// node --test tools/leaving.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import vm from "node:vm";

const dir = new URL("../campus/app/", import.meta.url), text = (f) => fs.readFileSync(new URL(f, dir), "utf8"), tick = () => new Promise((r) => setTimeout(r, 5));
const UID = "00000000-0000-4000-8000-000000000001";

// A pretend phone with one screen. `$` finds only what the screen that is open now has written.
const phone = () => {
  const S = {}, said = [], later = [], loose = []; let parts = new Map(), html = "";
  const el = () => { let h = ""; return { isConnected: true, dataset: {}, style: {}, value: "", textContent: "", get innerHTML() { return h; }, set innerHTML(v) { h = v; html += v; }, setAttribute() {}, addEventListener() {}, scrollIntoView() {}, focus() {}, reset() {}, querySelector: () => null, querySelectorAll: () => [] }; };
  const has = (s) => (s[0] === "[" ? html.includes(s.slice(1, -1).replace(/=(\w+)/, '="$1"')) : s[0] === "." ? html.includes(`class="${s.slice(1)}"`) : s.startsWith("form") ? html.includes("<form") : true);
  const $ = (s) => { if (!has(s)) return null; if (!parts.has(s)) parts.set(s, el()); return parts.get(s); };
  const page = (t, h) => { for (const e of parts.values()) e.isConnected = false; parts = new Map(); html = t + h; }, toast = (t) => said.push(t);
  const w = { location: { protocol: "https:", href: "https://example.org/app/", hash: "", search: "", replace() {} }, history: { replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, document: { hidden: false, cookie: "", addEventListener() {}, querySelector: () => null }, navigator: {}, crypto: globalThis.crypto, URL, URLSearchParams, Blob, FormData: class { constructor(f) { this.f = f; } [Symbol.iterator]() { return Object.entries(this.f)[Symbol.iterator](); } }, console, fetch: async () => { throw new TypeError("Load failed"); }, setTimeout: (f) => later.push(f), clearTimeout() {}, setInterval() {}, clearInterval() {}, addEventListener() {} };
  w.window = w; vm.createContext(w); for (const f of ["logic.js", "who.js", "entry.js", "cloud.js", "people.js", "cloudui.js", "team.js"]) vm.runInContext(text(f), w);
  const A = w.CampusApp, C = A.cloud, app = { ...el(), classList: { add() {}, remove() {} } };
  // The real function for forms, taken out of the file with the screens, which needs a whole browser.
  const onForm = vm.runInContext("($, toast) => {" + /const onForm = .*/.exec(text("app.js"))[0] + "\nreturn onForm; }", w)($, toast);
  C.on = true; C.session = { access: "t", uid: UID }; C.profile = { id: UID, name: "Asha Rani", ready: true, admin: true, role: "student", seen_as: "public" };
  Object.assign(A, { hub: () => "", face: () => "", UI: {}, glyph: () => "", marketTabs: () => "", bindMarketTabs() {}, putFaces() {}, badge() {}, demoOffers: () => "", ago: () => "now", install: { bind() {} }, entryScreens() {} });
  const o = { S, app, $, page, esc: String, ul: String, opts: () => "", icon: () => "", toast, onForm, removeBtn() {}, share() {}, local: () => [], inapp: false, chrome: () => "", go() {}, more: () => "", kindBar: () => "", shrink() {} };
  A.peopleScreens(o); A.cloudScreens(o); A.teamScreens(o);
  const catching = (e) => loose.push(e.message); process.on("unhandledRejection", catching);
  return { S, C, A, $, said, later, loose, at: (h) => { w.location.hash = h; }, leave: () => { w.location.hash = "#photos"; page("Photos", ""); }, end: async () => { await tick(); process.off("unhandledRejection", catching); } };
};

test("a form whose saving fails says so on its own screen, and at the bottom when the person has left it", async () => {
  for (const gone of [false, true]) {
    const p = phone(); p.at("#feedback"); p.S.feedback(); let fail; p.C.feedback = () => new Promise((_, n) => { fail = n; });
    const err = p.$(".err"); p.$("form").onsubmit({ preventDefault() {}, target: { mood: "4", body: "good" } }); if (gone) p.leave();
    fail(Object.assign(new Error("offline"), { offline: true })); await p.end(); assert.deepEqual(p.loose, []);
    if (gone) { assert.equal(p.said.length, 1); assert.match(p.said[0], /^No internet/); } else { assert.match(err.textContent, /^No internet/); assert.deepEqual(p.said, []); }
  }
});

test("a search begins a moment after the last letter: nothing breaks when the person is on another screen by then", async () => {
  for (const [name, hash, field, stub] of [["people", "#people", "[data-q]", (C, n) => { C.findPeople = async () => { n.asked++; return []; }; }], ["market", "#market", "[data-q]", (C, n) => { C.offers = async () => { n.asked++; return { list: [], more: false }; }; }], ["team", "#team", "[data-q]", (C, n) => { C.teamMe = async () => ({ owner: true, powers: [] }); C.teamList = C.teamLog = C.teamWaiting = async () => []; C.teamFind = async () => { n.asked++; return []; }; }]]) {
    const p = phone(), n = { asked: 0 }; stub(p.C, n); p.at(hash); p.S[name](); await tick(); await tick(); const before = n.asked;
    p.$(field).oninput({ target: { value: "meena" } }); const search = p.later.at(-1); assert.ok(search, name); p.leave();
    await assert.doesNotReject(async () => search(), name); await p.end(); assert.deepEqual(p.loose, [], name); assert.equal(n.asked, before, name + ": nothing is asked for a screen that is gone");
  }
});

test("no late answer writes into a field for errors that may be gone", () => {
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".js"))) assert.doesNotMatch(text(f), /\.catch\(\(\w\) => \{[^}]*\$\("\.err"\)\./, f);
  assert.match(text("cloudui.js"), /to\("enter"\); \} else wrong\(C\.say\(e\)\)/, "logging in: the emergency numbers can be opened while it waits");
});
