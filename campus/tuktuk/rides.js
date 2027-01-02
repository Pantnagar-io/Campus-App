/* Booking a tuk-tuk: talks to the database (supabase/migrations/20261230_tuktuk_rides.sql). No screens here: rideStudent.js and rideDriver.js have them.
   The database decides everything; this file asks, asks again, and tells the screens what is true. It asks every few seconds instead of listening on
   a live channel: the server needs the driver's position anyway, late offers move on only when somebody asks, and every answer is checked anew.
   The login is the one of the app (campus/app/cloud.js), kept on this phone under the same name. */
(() => {
  "use strict";
  const TT = (window.TukTuk = window.TukTuk || {});
  const KEY = "pantnagar-app:v1:session";
  // Seconds between two questions, by what is going on.
  const PACE = { idle: 30, ended: 30, searching: 3, accepted: 4, arrived: 4, riding: 8, hidden: 20, duty: 8, offer: 4, driving: 5 };
  TT.RIDE_PACE = PACE;
  const SAY = {
    login: ["Log in to the Campus App first.", "पहले कैंपस ऐप में लॉग इन करें।"],
    offline: ["No internet. Nothing was sent. Try again.", "इंटरनेट नहीं है। कुछ नहीं भेजा गया। फिर कोशिश करें।"],
    blocked: ["This account cannot use rides. Write to the team.", "यह खाता सवारी के लिए बंद है। टीम को लिखें।"],
    wrong_code: ["That code is not right. Ask the student again.", "कोड सही नहीं है। छात्र से फिर पूछें।"],
    locked: ["Too many wrong codes. Wait a minute.", "बहुत बार गलत कोड। एक मिनट रुकें।"],
    busy: ["You already have an open ride.", "आपकी एक सवारी पहले से चल रही है।"],
    gone: ["This is over. Look at the screen again.", "यह खत्म हो चुका है। स्क्रीन फिर देखें।"],
    not_driver: ["You cannot drive yet. The team has to say yes first.", "आप अभी नहीं चला सकते। पहले टीम की हाँ चाहिए।"],
    adult: ["Rides are for people aged 18 or older. Please say that you are.", "सवारी 18 साल या उससे बड़े लोगों के लिए है। कृपया बताएँ कि आप हैं।"],
    terms: ["Open the Campus App once and say yes to the terms.", "एक बार कैंपस ऐप खोलें और शर्तों को हाँ कहें।"],
    profile: ["Something is missing. Fill in your name and details.", "कुछ बाकी है। अपना नाम और जानकारी भरें।"],
    place: ["Choose two different places on the campus, for 1 to 4 people.", "कैंपस पर दो अलग जगहें चुनें, 1 से 4 लोगों के लिए।"],
    closed: ["Booking is not open yet.", "बुकिंग अभी शुरू नहीं हुई है।"],
    slow: ["Too many requests. Try again in an hour.", "बहुत बार पूछा गया। एक घंटे बाद कोशिश करें।"],
    riding: ["The ride has already begun.", "सवारी शुरू हो चुकी है।"],
    on_duty: ["You are on duty as a driver. End that first.", "आप ड्यूटी पर हैं। पहले उसे खत्म करें।"],
    not_allowed: ["This is not yours to change.", "इसे आप नहीं बदल सकते।"],
    papers_new: ["The driver has sent other papers since. Open them again.", "ड्राइवर ने नए कागज़ भेजे हैं। उन्हें फिर से देखें।"],
    papers: ["All three papers are needed: licence, registration and insurance.", "तीनों कागज़ ज़रूरी हैं: लाइसेंस, गाड़ी के कागज़ और बीमा।"],
    failed: ["That did not work. Try again.", "यह नहीं हुआ। फिर कोशिश करें।"],
  };
  const fail = (code, more) => { const c = SAY[code] ? code : "failed"; return Object.assign(new Error(SAY[c][0]), { code: c, say: SAY[c][0], hi: SAY[c][1] }, more); };
  const latin = (s) => String(s == null ? "" : s).replace(/[०-९]/g, (d) => d.charCodeAt(0) - 0x966).replace(/\D/g, "").slice(0, 8);

  // `env` is only for tests: fetch, store, now, setTimeout, clearTimeout, page, on, settings.
  TT.createRides = (env = {}) => {
    const web = (...a) => (env.fetch || fetch)(...a), now = () => (env.now ? env.now() : Date.now());
    const wait = (fn, ms) => (env.setTimeout || setTimeout)(fn, ms), unwait = (t) => (env.clearTimeout || clearTimeout)(t);
    const store = () => env.store || localStorage, page = env.page || (typeof document === "undefined" ? { visibilityState: "visible" } : document);
    const hidden = () => page.visibilityState === "hidden", sleep = (ms) => new Promise((ok) => wait(ok, ms));
    let memory = null;   // where storage is blocked
    const read = () => { try { const v = JSON.parse(store().getItem(KEY)); return v && v.access && v.uid ? v : null; } catch { return memory; } };
    const write = (v) => { memory = v; try { store().setItem(KEY, JSON.stringify(v)); } catch { /* storage is blocked */ } };

    // --- The server ---
    // Such a key can read and change everything, so it is never used from a page, whoever wrote it into the settings.
    const secret = (key) => { if (/^sb_secret_/.test(key)) return true; try { return JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role === "service_role"; } catch { return false; } };
    let cfg = null;
    const settings = async () => {
      if (cfg) return cfg;
      if (env.settings) return (cfg = env.settings);
      let c = window.TUKTUK_CONFIG;
      if (!c || !(c.supabaseUrl || c.VITE_SUPABASE_URL)) { let r; try { r = await web("../tuktuk/config.json", { cache: "no-cache" }); } catch { throw fail("offline"); } if (!r.ok) throw fail("offline"); c = await r.json(); }
      const url = String(c.supabaseUrl || c.VITE_SUPABASE_URL || "").trim().replace(/\/+$/, ""), key = String(c.supabaseAnonKey || c.VITE_SUPABASE_ANON_KEY || "").trim();
      if (!/^https:\/\/[^/]+$|^http:\/\/localhost(:\d+)?$/.test(url) || !key || secret(key)) throw fail("failed");
      return (cfg = { url, key });
    };
    // { status, body }. Throws `offline` when no answer came, also after `ms`.
    const post = async (path, body, token, ms = 10000) => {
      const c = await settings(), stop = new AbortController(), t = wait(() => stop.abort(), ms);
      try {
        const r = await web(c.url + path, { method: "POST", signal: stop.signal, headers: { apikey: c.key, Authorization: "Bearer " + (token || c.key), "Content-Type": "application/json" }, body: JSON.stringify(body) }), text = await r.text();
        let v = null; try { v = text ? JSON.parse(text) : null; } catch { /* not JSON: a page of a hotspot, or the service is down */ if (r.ok) throw fail("offline"); }
        return { status: r.status, body: v };
      } catch (e) { throw e.code === "offline" ? e : fail("offline"); } finally { unwait(t); }
    };
    // The papers of drivers: private photos. A big one over a slow line may take a minute. Only the driver and the owner can open them.
    const PAPERS = ["licence", "registration", "insurance"], BOX = "driver_papers";
    const file = async (method, path, body, type = "application/json") => {
      const c = await settings(), s = await session(), stop = new AbortController(), t = wait(() => stop.abort(), 60000);
      try {
        const r = await web(c.url + "/storage/v1/object/" + path, { method, signal: stop.signal, headers: { apikey: c.key, Authorization: "Bearer " + s.access, ...(body ? { "Content-Type": type } : {}) }, body });
        if (r.status === 401) throw fail("login"); if (r.status === 429 || r.status >= 500) throw fail("offline"); if (!r.ok) throw fail("failed"); return r;
      } catch (e) { throw e.code && SAY[e.code] ? e : fail("offline"); } finally { unwait(t); }
    };
    // What this driver sent before and no longer needs. Never fails: it is tried again with the next papers.
    const tidy = async (keep) => { try { const { uid } = await session(), l = JSON.parse(await (await file("POST", "list/" + BOX, JSON.stringify({ prefix: uid, limit: 100 }))).text()), old = l.map((f) => `${uid}/${f.name}`).filter((x) => !keep.includes(x)); if (old.length) await file("DELETE", BOX, JSON.stringify({ prefixes: old })); } catch { /* next time */ } };
    const word = () => Array.from(crypto.getRandomValues(new Uint8Array(15)), (b) => (b % 36).toString(36)).join("");
    // The session is read fresh each time: the app may have renewed it in another window, or somebody else may have logged in.
    // One that the app must renew is never deleted here: only the app logs people out.
    let renewing = null;
    const renew = (old) => renewing || (renewing = (async () => {
      const r = await post("/auth/v1/token?grant_type=refresh_token", { refresh_token: old.refresh }), cur = read();
      if (!cur || cur.uid !== old.uid) throw fail("login");                       // logged out meanwhile
      if (cur.access !== old.access) return cur;                                  // another window was quicker
      if (r.status === 429 || r.status >= 500) throw fail("offline");
      if (r.status !== 200 || !r.body || !r.body.access_token) throw fail("login");
      const v = { ...cur, access: r.body.access_token, refresh: r.body.refresh_token, until: now() + (r.body.expires_in || 3600) * 1000 };
      write(v); return v;
    })().finally(() => { renewing = null; }));
    const session = async () => { const s = read(); if (!s) throw fail("login"); return s.until - now() > 60000 ? s : renew(s); };
    const rpc = async (name, args = {}, ms) => {
      let s = await session(), r = await post("/rest/v1/rpc/ride_" + name, args, s.access, ms);
      // The phone's clock may be wrong, so the server's word about the token counts.
      if (r.status === 401) { const cur = read(); s = cur && cur.access !== s.access ? cur : await renew(s); r = await post("/rest/v1/rpc/ride_" + name, args, s.access, ms); }
      if (r.status === 401) throw fail("login");
      if (r.status === 429 || r.status >= 500 && !(r.body && /^ride:/.test(r.body.message))) throw fail("offline");
      if (r.status >= 300) throw fail((/^ride:(\w+)$/.exec((r.body && r.body.message) || "") || [])[1] || "failed");
      if (r.body && r.body.error) throw fail(r.body.error, { left: r.body.left, wait: r.body.wait });
      return { v: r.body, uid: s.uid };
    };
    // Every step may be sent twice: the database gives the same answer again. So a lost answer is asked for once more. Only a wrong code would count twice.
    const send = async (name, args) => { try { return await rpc(name, args); } catch (e) { if (e.code !== "offline" || name === "start") throw e; await sleep(800); return rpc(name, args); } };
    // A second tap while the first is on its way gets the same answer.
    const going = new Map();
    const once = (name, args = {}) => { const k = name + JSON.stringify(args); if (!going.has(k)) going.set(k, send(name, args).finally(() => going.delete(k))); return going.get(k); };

    // --- Time: the server's times are moved to this phone's clock ---
    let shift = null;
    const clock = (server) => { const d = now() - Date.parse(server); if (Number.isFinite(d) && (shift === null || Math.abs(d - shift) > 1500)) shift = d; };
    const local = (v) => {
      if (Array.isArray(v)) return v.map(local);
      if (!v || typeof v !== "object") return v;
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /(^|_)at$/.test(k) && typeof x === "string" ? new Date(Date.parse(x) + (shift || 0)).toISOString() : local(x)]));
    };

    // --- One loop for each side. All screens of a side hear the same state. ---
    const side = (name, pick, pace) => {
      const heard = new Set(); let state, uid = "", seen = 0, live = false, timer = 0, busy = null, bad = 0, told = "";
      const same = (v) => JSON.stringify(v, (k, x) => (k === "left" ? undefined : x));
      const tell = () => { const k = same(state) + live; if (k === told) return; told = k; for (const fn of [...heard]) say(fn); };
      const say = (fn) => { try { fn(state === undefined ? pick({}) : state, { live, known: state !== undefined }); } catch (e) { console.error(e); } };
      const clear = () => { state = undefined; seen = 0; told = ""; };
      const take = ({ v, uid: who }) => {
        const cur = read(); if (!cur || cur.uid !== who) throw fail("login");     // an answer for somebody who is no longer logged in
        if (who !== uid) { clear(); uid = who; }
        clock(v.now); const t = Date.parse(v.now); if (t < seen) return pick(local(v));   // an older answer that came late
        seen = t; state = pick(local(v)); live = true; bad = 0; tell(); return state;
      };
      const plan = () => { unwait(timer); if (!heard.size) return; const p = pace(state), s = bad ? Math.min(p && p <= PACE.duty ? 5 : 20, 2 ** bad) : p; if (s) timer = wait(quiet, s * 1000); };
      const ask = () => {
        if (busy) return busy;
        unwait(timer);
        busy = (async () => { try { const p = pace(state), [what, args] = name(); return take(await rpc(what, args, p && p <= PACE.duty ? 6000 : 10000)); } catch (e) {
          bad = Math.min(bad + 1, 6); live = false; const cur = read();
          if (e.code === "login" || !cur || (uid && cur.uid !== uid)) { clear(); uid = ""; state = pick({}); bad = 6; }   // nobody is logged in: nothing of the last person stays on the screen
          tell(); throw e;
        } finally { busy = null; plan(); } })();
        return busy;
      };
      const quiet = () => { ask().catch(() => {}); };
      return {
        take: (r) => { const s = take(r); plan(); return s; }, ask, quiet, get state() { return state; }, get on() { return heard.size > 0; }, get busy() { return busy; },
        lost: () => { if (heard.size && state !== undefined) { live = false; tell(); } },
        wake: () => { if (heard.size) { bad = 0; quiet(); } }, plan,
        watch: (fn) => {
          const h = (...a) => fn(...a); heard.add(h);
          if (state !== undefined && (read() || {}).uid === uid) say(h);
          quiet();
          return () => { heard.delete(h); if (!heard.size) unwait(timer); };
        },
      };
    };
    const student = side(() => ["mine"], (v) => v.ride || null, (r) => { const s = !r ? PACE.idle : r.ended_at ? PACE.ended : PACE[r.state]; return hidden() ? Math.max(s, PACE.hidden) : s; });

    // The driver: one call takes the position and gives back the state. A position is sent only while the page is on the screen. A phone that stands
    // still gives no new one, so the last one counts for ten minutes; after that the server hears nothing and forgets it.
    let spot = null, sent = 0;
    const position = () => { sent = now(); return spot && !hidden() && Math.abs(now() - spot.t) < 600000 && driver.state && driver.state.duty ? spot.v : {}; };
    const beat = (s) => (hidden() ? 0 : !s ? PACE.idle : s.ride && !s.ride.ended_at ? PACE.driving : s.offer ? PACE.offer : s.duty ? PACE.duty : PACE.idle);
    const driver = side(() => ["here", position()], (v) => ({ duty: !!v.duty, phone: v.phone || null, offer: v.offer || null, ride: v.ride || null }), beat);
    const n = (x, lo, hi) => (typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi ? x : null);

    let left = 0;
    const wake = () => {
      if (hidden()) { left = left || now(); driver.plan(); return; }
      if (left && Math.abs(now() - left) > 60000) spot = null;   // where the driver was a while ago is not where they are
      left = 0; student.wake(); driver.wake();
    };
    const lost = () => { student.lost(); driver.lost(); };
    const on = env.on || ((what, fn) => { if (what === "visibilitychange") { if (page.addEventListener) page.addEventListener(what, fn); } else if (typeof addEventListener === "function") addEventListener(what, fn); });
    on("visibilitychange", wake); on("online", wake); on("offline", lost); on("pageshow", (e) => { if (e && e.persisted) wake(); }); on("storage", (e) => { if (e && e.key === KEY) wake(); });

    const place = (p) => ({ lat: p && p.lat, lng: p && p.lng, name: String((p && p.name) || "").slice(0, 60) });
    const S = async (name, args) => student.take(await once(name, args)), D = async (name, args) => { return driver.take(await once(name, args)); }, V = async (name, args) => (await once(name, args)).v;
    const text = (s, most) => String(s == null ? "" : s).trim().slice(0, most);
    // cancel and end belong to both sides: the answer says which one (only a driver's has `duty`).
    const both = async (name, args) => { const r = await once(name, args); return "duty" in r.v ? driver.take(r).ride : student.take(r); };

    return {
      signedIn: () => !!read(),
      adult: () => V("adult"),
      quote: ({ from, to }) => V("quote", { a: place(from), b: place(to) }),
      nearby: () => V("nearby"),
      ask: ({ from, to, people }) => S("ask", { a: place(from), b: place(to), heads: Math.round(Number(people)) || 0 }),
      mine: () => S("mine"),
      watch: student.watch,
      history: async () => { const v = await V("history"); clock(v.now); return local(v.list); },
      cancel: (id, why) => both("cancel", { ride: id, reason: text(why, 60) }),
      rate: (id, stars, note) => V("rate", { ride: id, stars: Math.round(Number(stars)) || 0, words: text(note, 300) }).then(() => { student.wake(); driver.wake(); }),
      report: (id, why, note) => V("report", { ride: id, reason: text(why, 60), words: text(note, 300) }).then(() => {}),

      me: () => V("driver_me"),
      // `papers` has a photo (Blob) for each of the three. A photo that has arrived is replaced by its place there, so a second try sends only the rest.
      apply: async ({ name, tag, papers = {} }) => {
        if (PAPERS.some((k) => !papers[k])) throw fail("papers");
        for (const k of PAPERS) if (typeof papers[k] !== "string") { const to = `${(await session()).uid}/${word()}.jpg`; await file("POST", `${BOX}/${to}`, papers[k], "image/jpeg"); papers[k] = to; }
        const l = PAPERS.map((k) => papers[k]), r = await V("apply", { called: text(name, 40), number: text(tag, 14), licence: l[0], registration: l[1], insurance: l[2] }); await tidy(l); return r;
      },
      paper: async (path) => (await file("GET", `authenticated/${BOX}/${path}`)).blob(),
      remind: () => V("remind"),
      duty: async (yes, phone) => { const s = await D("duty", { yes: !!yes, device: text(phone, 40) }); if (!yes) spot = null; else if (spot) { try { return await driver.ask(); } catch { /* the loop goes on */ } } return s; },
      // Never fails. The position goes out at once when it is time, otherwise with the next question.
      here: async (p) => {
        const lat = n(p && p.lat, -90, 90), lng = n(p && p.lng, -180, 180); if (lat === null || lng === null) return;
        const first = !spot || (!spot.v.lat && !spot.v.lng); spot = { t: now(), v: { lat, lng, heading: n(p.heading, -360, 720), speed: n(p.speed, 0, 60) } };
        const s = driver.state; if (hidden() || !read() || (s && !s.duty) || (!first && Math.abs(now() - sent) < (s ? beat(s) : PACE.duty) * 1000)) return;
        try { if (!s) await driver.ask(); if (driver.state.duty) await driver.ask(); } catch { /* the loop tries again */ }
      },
      // The driver left the campus. The server hears only that, not where: 0, 0 is outside, so it forgets the last place and offers no rides.
      away: async () => { const was = spot; spot = { t: now(), v: { lat: 0, lng: 0, heading: null, speed: null } }; const s = driver.state; if ((was && !was.v.lat && !was.v.lng) || hidden() || !read() || (s && !s.duty)) return; try { await driver.ask(); } catch { /* the loop tries again */ } },
      watchDriver: driver.watch,
      answer: (offer, yes) => D("answer", { offer, yes: !!yes }),
      arrived: async (id) => (await D("arrived", { ride: id })).ride,
      start: async (id, code) => (await D("start", { ride: id, code: latin(code) })).ride,
      end: (id) => both("end", { ride: id }),
      today: async () => { const v = await V("today"); clock(v.now); return { rides: local(v.rides) }; },

      open: () => V("open"),          // the switch itself
      allowed: () => V("allowed"),    // may I book or drive now: it is on, or I am the owner or a tester
      setOpen: (yes) => V("set_open", { yes: !!yes }),
      testers: async () => local(await V("testers")),
      setTester: (id, yes) => V("set_tester", { who: id, yes: !!yes }).then(() => {}),
      drivers: async () => local(await V("drivers")),
      // After a no the photos are deleted: they are not needed any more.
      decide: async (id, what, note, papers) => { await V("decide", { who: id, what, words: text(note, 300), ...(what === "ok" && papers && papers.at ? { looked: papers.at } : {}) }); if (what === "no" && papers) await file("DELETE", BOX, JSON.stringify({ prefixes: PAPERS.map((k) => papers[k]) })).catch(() => {}); },
      reports: async () => local(await V("reports")),
      closeReport: (id, note) => V("report_close", { report: id, words: text(note, 300) }).then(() => {}),
    };
  };
  TT.rides = TT.createRides();
  // A driver's account is only for driving: it sees neither the student's side nor the rest of the app (campus/app/cloudui.js does the same there).
  TT.onlyDrives = () => { try { const p = JSON.parse(localStorage.getItem("pantnagar-app:v1:profile")); return !!(p && p.year === "Driver" && !p.admin && localStorage.getItem(KEY)); } catch { return false; } };
})();
