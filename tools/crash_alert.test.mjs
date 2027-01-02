// Checks the alert about a broken screen on the owner's phone: node --test tools/crash_alert.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import vm from "node:vm";

const read = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8"), SQL = read("supabase/migrations/20270103_crash_alert.sql");
const URL_ = /'url', '(#\w+)', 'tag', 'crash'/.exec(SQL)[1];

test("only a new error alerts, only the owner, and never too often", () => {
  assert.match(SQL, /create trigger push_crash after insert on private\.crashes for each row/); assert.doesNotMatch(SQL, /after insert or update|after update/);
  assert.match(SQL, /where t\.owner and p\.admin and not p\.blocked/); assert.match(SQL, /interval '30 minutes'/); assert.match(SQL, /interval '24 hours'\) >= 3/);
  assert.match(SQL, /exception when others then raise warning/, "an alert that fails never loses the error");
});

test("the words of the error are not in the alert, and nobody else may ask for it", () => {
  const job = /if what = 'crash' then ([^;]*);/.exec(SQL)[1]; assert.match(job, /c\.screens\[1\]/); assert.match(job, /c\.browsers\[1\]/); assert.doesNotMatch(job, /c\.(what|file|line)\b/);
  assert.match(SQL, /return private\.push_job_before_crash\(what, row_id, page\)/, "the other alerts go on"); assert.equal((SQL.match(/security definer set search_path = ''/g) || []).length, 3);
  assert.match(SQL, /revoke all on function public\.push_job\(text, text, integer\), private\.push_job_before_crash\(text, text, integer\), private\.owner_phones\(\), private\.push_crash\(\) from public, anon, authenticated; grant execute on function public\.push_job\(text, text, integer\) to service_role;/);
});

test("a tap on the alert opens the list of broken screens", async () => {
  const run = async (open) => {
    const on = {}, went = [], win = { url: "https://example.org/app/#home", focus: async () => win, postMessage: (m, ports) => { if (m.ask) ports[0].postMessage({ app: true }); else went.push(m.go); } };
    const self = { addEventListener: (k, f) => { on[k] = f; }, location: { pathname: "/app/sw.js" }, clients: { matchAll: async () => (open ? [win] : []), openWindow: async (u) => { went.push(u); } } };
    vm.runInNewContext(read("campus/app/sw.js"), { self, URL, MessageChannel, setTimeout, Promise });
    let end; on.notificationclick({ notification: { close() {}, data: { go: URL_ } }, waitUntil: (p) => { end = p; } }); await end; return went;
  };
  assert.deepEqual(await run(false), ["./#crashes"]); assert.deepEqual(await run(true), ["#crashes"]);
});

test("whoever is not on the team is sent home from that list", () => {
  for (const [profile, to] of [[{ ready: true, admin: false }, "#home"], [null, "#home"], [{ ready: true, admin: true }, ""]]) {
    let went = "", title = ""; const S = {}, w = { location: { hash: URL_, replace: (u) => { went = u; } }, CampusApp: { cloud: { on: true, session: {}, profile, crashes: () => new Promise(() => {}) } } };
    w.window = w; vm.runInNewContext(read("campus/app/team.js"), w); w.CampusApp.teamScreens({ S, app: {}, page: (t) => { title = t; } }); S.crashes(); assert.equal(went, to); assert.equal(title, to ? "" : "Broken screens");
  }
});
