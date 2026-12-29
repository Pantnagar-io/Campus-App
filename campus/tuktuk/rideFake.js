/* TT.rides without a server, for trying and testing: made-up people, kept in this browser, so two tabs (student and driver) can do a
   whole ride together. It works only on localhost and only with ?fake in the address, and the published site does not contain it
   (tools/tuktuk_site.mjs leaves it out; tools/ride_preview.mjs puts it in).
   ?fake&case=...  what happens (see CASES), &gps=no|off|rough|outside  what the phone's position does, &speed=4  how fast made-up things go,
   &run=...  a word for a new beginning; tabs with the same one meet. */
(() => {
  "use strict";
  const q = typeof location === "undefined" ? null : new URLSearchParams(location.search);
  if (!q || !q.has("fake") || !["localhost", "127.0.0.1"].includes(location.hostname)) return;
  const TT = (window.TukTuk = window.TukTuk || {}), RUN = q.get("run") || localStorage.getItem("tuktuk-run") || "1", DB = "tuktuk-fake-" + RUN, CASE = q.get("case") || "", SPEED = Math.max(1, Math.min(20, +q.get("speed") || 1)), GPS = q.get("gps") || "";
  // alone: the other side is made up. nobody: no driver. refuse: every driver says no. cancels: the other side cancels. lost: this phone's internet is lost for 20 s in a ride.
  // closed: booking is not open yet. adult: the age has not been said.
  // new, waiting, stopped: the driver's approval. out: not logged in. blocked: a blocked account.
  const now = () => Date.now(), iso = (t = now()) => new Date(t).toISOString(), OPEN = ["searching", "accepted", "arrived", "riding"], fail = (code, say) => Object.assign(new Error(say), { code, say });
  const DRIVERS = [["d1", "Ramesh Kumar", "UK06 TA 1234", 4.8], ["d2", "Suresh Arya", "UK06 TA 2210", 4.6], ["d3", "Imran Ali", "UK06 TA 3345", 4.9], ["d4", "Gurpreet Singh", "UK06 TA 4471", null]];
  const fresh = () => ({ drivers: DRIVERS.map(([id, name, tag, rating], i) => ({ id, name, tag, rating, state: i ? "ok" : "ok", on: false, lat: 29.0225 + i * 0.002, lng: 79.488 + i * 0.0025, heading: 0, at: 0, bot: i > 0, rides: 12 * i, note: "", asked_at: iso() })), rides: [], reports: [], testers: [], open: true, adult: false, n: 1 });
  if (q.get("run")) localStorage.setItem("tuktuk-run", RUN);
  // The state is in IndexedDB, because there one tab waits for the other; localStorage may show a tab an old copy, and a ride gets lost.
  let cache = { ...fresh(), v: 0 }, base = null; const load = () => cache, bc = new BroadcastChannel(DB);
  const store = () => (base = base || new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore("s"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
  let geo = null, dark = 0; const paths = new Map(), offline = () => navigator.onLine === false || now() < dark;
  TT.fake = { offline: (ms) => { dark = now() + ms; }, get db() { return load(); }, set: (fn) => change(fn), geo: (g) => { geo = g; } };

  const metres = (a, b) => Math.hypot((a.lat - b.lat) * 110540, (a.lng - b.lng) * 97340);
  const change = async (fn) => {
    const b = await store();
    return new Promise((ok, no) => {
      const t = b.transaction("s", "readwrite"), s = t.objectStore("s"), r = s.get("db"); let d, out, err;
      r.onsuccess = () => { d = r.result || { ...fresh(), v: 0 }; tick(d); try { out = fn(d); } catch (e) { err = e; } d = JSON.parse(JSON.stringify(d)); d.v++; out = out === undefined ? null : JSON.parse(JSON.stringify(out)); s.put(d, "db"); };
      t.oncomplete = () => { if (d.v > cache.v) cache = d; bc.postMessage(d); setTimeout(() => subs.forEach((f) => f()), 0); if (err) no(err); else ok(out); }; t.onerror = () => no(t.error);
    });
  };
  const say = async (fn) => { await new Promise((r) => setTimeout(r, 180)); if (offline()) throw fail("offline", "No internet. Try again. / इंटरनेट नहीं।"); return change(fn); };
  // Moves a made-up tuk-tuk along the roads; true when it is there.
  function drive(d, to, dt) {
    if (!geo) return false;
    const k = d.id + to.lat + to.lng; let w = paths.get(k); const [x, z] = geo.toXZ(d.lat, d.lng);
    if (!w) { const r = geo.route(x, z, ...geo.toXZ(to.lat, to.lng)); w = { p: r.p, i: 0 }; paths.set(k, w); }
    let left = 5.2 * SPEED * dt, cx = x, cz = z;
    while (left > 0 && w.i < w.p.length) { const tx = w.p[w.i], tz = w.p[w.i + 1], l = Math.hypot(tx - cx, tz - cz); if (l > 0.5) d.heading = Math.round(geo.headingOf(cx, cz, tx, tz)); if (l <= left) { cx = tx; cz = tz; left -= l; w.i += 2; } else { cx += ((tx - cx) * left) / l; cz += ((tz - cz) * left) / l; left = 0; } }
    [d.lat, d.lng] = geo.toLL(cx, cz); d.at = now(); return w.i >= w.p.length;
  }
  const driverOf = (d, r) => d.drivers.find((x) => x.id === r.driver), end = (r, state, by = "", why = "") => { r.state = state; r.ended_at = iso(); r.cancelled_by = by || null; r.why = why || null; r.offer = null; };
  function ask(d, who, name, rating, v) { const r = { id: "r" + d.n++ + "-" + Math.random().toString(36).slice(2, 7), who, rider: { name, rating }, state: "searching", from: v.from, to: v.to, people: v.people, km: +(metres(v.from, v.to) * 1.3 / 1000).toFixed(1), code: who === "bot" ? "1111" : String(1000 + Math.floor(Math.random() * 9000)), driver: null, tried: [], offer: null, wrong: 0, asked_at: iso(), accepted_at: null, arrived_at: null, started_at: null, ended_at: null, cancelled_by: null, why: null }; d.rides.push(r); return r; }
  // What the server's clock does: offers move on, silent drivers go off duty, and the made-up people act.
  function tick(d) {
    const t = now(), dt = Math.min(4, (t - (d.t || t)) / 1000); d.t = t;
    for (const x of d.drivers) { if (x.on && !x.bot && t - x.at > 120e3) x.on = false; if (x.bot) { x.on = CASE === "alone" || CASE === "refuse" || (CASE === "cancels" && ROLE() === "student") ? true : ["nobody", "new", "papers"].includes(CASE) ? false : x.on; x.at = t; } }
    for (const r of d.rides) {
      const age = t - Date.parse(r.asked_at), x = driverOf(d, r);
      if (r.state === "searching") {
        if (age > 180e3 / SPEED) { end(r, "nobody"); continue; }
        if (r.offer && t > r.offer.until) { r.tried.push(r.offer.driver); r.offer = null; }
        if (!r.offer) { const busy = new Set(d.rides.filter((o) => OPEN.includes(o.state)).flatMap((o) => [o.driver, o.offer && o.offer.driver])), c = d.drivers.filter((y) => y.on && !y.out && y.state === "ok" && !busy.has(y.id) && !r.tried.includes(y.id)).sort((a, b) => a.bot - b.bot || metres(a, r.from) - metres(b, r.from))[0]; if (c) r.offer = { id: r.id + "-" + c.id, driver: c.id, until: t + 20e3, at: t }; }
        else { const y = d.drivers.find((o) => o.id === r.offer.driver); if (y.bot && t - r.offer.at > 3000) { if (CASE === "refuse") { r.tried.push(y.id); r.offer = null; } else { r.state = "accepted"; r.driver = y.id; r.offer = null; r.accepted_at = iso(); } } }
      } else if (x && x.bot) {
        if (r.state === "accepted") { if (CASE === "cancels" && t - Date.parse(r.accepted_at) > 6000) end(r, "cancelled", "driver", "टुक-टुक खराब है / My tuk-tuk broke down"); else if (drive(x, r.from, dt)) { r.state = "arrived"; r.arrived_at = iso(); } }
        else if (r.state === "arrived" && t - Date.parse(r.arrived_at) > 7000) { r.state = "riding"; r.started_at = iso(); }
        else if (r.state === "riding" && drive(x, r.to, dt)) { end(r, "done"); x.rides++; }
      }
      if (r.who === "bot" && CASE === "cancels" && r.state === "accepted" && t - Date.parse(r.accepted_at) > 7000) end(r, "cancelled", "student", "The wait is too long");
    }
    const m = d.drivers[0], had = d.rides.filter((r) => r.who === "bot"), last = had[had.length - 1];
    if (ROLE() === "driver" && geo && ["alone", "cancels", "refuse", "lost"].includes(CASE) && m.on && m.state === "ok" && !d.rides.some((r) => OPEN.includes(r.state)) && t - Math.max(last ? Date.parse(last.ended_at || last.asked_at) : 0, m.since || 0) > 5000) { const P = geo.popular, p = (i) => { const o = P[i % P.length], [lat, lng] = geo.toLL(o.x, o.z); return { lat, lng, name: o.name }; }; ask(d, "bot", "Asha Bisht", 4.9, { from: p(had.length + 4), to: p(had.length), people: 2 }); }
  }
  const ROLE = () => (/^#driver/.test(location.hash) ? "driver" : /^#student/.test(location.hash) || !location.hash ? "student" : "");
  const forStudent = (d, r) => { const x = driverOf(d, r); return { ...r, rider: null, offer: undefined, tried: undefined, who: undefined, wrong: undefined, driver: x ? { name: x.name.split(" ")[0], tag: x.tag, rating: x.rating, ...(["accepted", "arrived", "riding"].includes(r.state) && now() - x.at < 120e3 && !x.out ? { lat: x.lat, lng: x.lng, heading: x.heading, at: iso(x.at) } : { lat: null, lng: null, heading: null, at: null }) } : null }; };
  const forDriver = (d, r) => ({ ...forStudent(d, r), code: null, rider: { name: r.rider.name.split(" ")[0], rating: r.rider.rating } });
  const showing = (r) => OPEN.includes(r.state) || now() - Date.parse(r.ended_at) < 600e3, mine = (d) => { const l = d.rides.filter((r) => r.who === "s1" && showing(r)); return l.length ? forStudent(d, l[l.length - 1]) : null; };
  const get = (d, id, ...st) => { const r = d.rides.find((o) => o.id === id); if (!r || !st.includes(r.state)) throw fail("gone", "This ride is over. / यह सवारी खत्म हो चुकी है।"); return r; };
  const drv = (d) => { const l = d.rides.filter((r) => r.driver === "d1" && showing(r)), o = d.rides.find((r) => r.state === "searching" && r.offer && r.offer.driver === "d1"), r = l.length ? l[l.length - 1] : null; return { duty: d.drivers[0].on, phone: d.drivers[0].phone || null, ride: r && forDriver(d, r), offer: o && !(r && OPEN.includes(r.state)) ? { id: o.offer.id, left: Math.max(0, (o.offer.until - now()) / 1000), from: o.from, to: o.to, people: o.people, km: o.km, rider: { name: o.rider.name.split(" ")[0], rating: o.rider.rating } } : null }; };

  // Watching: this tab, other tabs, and a clock.
  const subs = new Set(); bc.onmessage = (e) => { if (e.data.v > cache.v) cache = e.data; subs.forEach((f) => f()); };
  const watch = (read) => (fn) => { let was = "", last = null; const go = () => { if (!cache.v) return; const live = !offline(); if (live) last = read(load()); const s = JSON.stringify([last, live], (k, v) => (k === "left" ? undefined : v)); if (s === was) return; was = s; fn(live || last ? last : read({ drivers: [{}], rides: [] }), { live }); }; subs.add(go); setTimeout(go, 150); return () => subs.delete(go); };
  if (typeof indexedDB !== "undefined") change(() => {});
  setInterval(() => { if (!offline()) change(() => {}); subs.forEach((f) => f()); }, 1000);
  if (CASE === "lost") { let once = false; subs.add(() => { if (once || !load().rides.some((r) => r.state === "accepted")) return; once = true; setTimeout(() => TT.fake.offline(20e3), 3000); }); }
  if (CASE && ["new", "waiting", "stopped", "papers"].includes(CASE)) change((d) => { const m = d.drivers[0]; m.state = { new: "none", waiting: "waiting", stopped: "stopped", papers: "papers" }[CASE]; m.on = false; m.note = CASE === "stopped" ? "Please bring your papers to the office." : ""; });

  const cancel = (by) => (id, why) => say((d) => { end(get(d, id, "searching", "accepted", "arrived"), "cancelled", by, why); });
  const old = (d) => { if (CASE === "adult" && !d.adult) throw fail("adult", "Say first that you are 18 or older."); }, shut = (d) => CASE === "closed" || !d.open;
  const isDriver = () => ROLE() === "driver";
  TT.rides = {
    fake: true, signedIn: () => CASE !== "out",
    quote: ({ from, to }) => say((d) => { const m = metres(from, to) * 1.3; return { km: +(m / 1000).toFixed(1), minutes: Math.max(1, Math.round(m / 250)), drivers: d.drivers.filter((x) => x.on && !x.out && x.state === "ok").length, wait: Math.min(...d.drivers.filter((x) => x.on && !x.out && x.state === "ok").map((x) => Math.ceil(metres(x, from) / 250) || 1), 99) % 99 || null }; }),
    nearby: () => say((d) => d.drivers.filter((x) => x.on && !x.out && x.state === "ok" && !d.rides.some((r) => r.driver === x.id && OPEN.includes(r.state))).map((x) => ({ lat: +x.lat.toFixed(3), lng: +x.lng.toFixed(3), heading: null }))),
    ask: (v) => say((d) => { if (CASE === "blocked") throw fail("blocked", "Your account is blocked from asking for rides. Write to the team."); old(d); if (shut(d)) throw fail("closed", "Booking is not open yet."); const now1 = d.rides.find((r) => r.who === "s1" && OPEN.includes(r.state)); if (now1) return forStudent(d, now1); return forStudent(d, ask(d, "s1", "Kavya Joshi", 4.7, v)); }),
    mine: () => say(mine), watch: watch(mine), cancel: (id, why) => cancel(isDriver() ? "driver" : "student")(id, why),
    rate: (id, stars) => say((d) => { const r = get(d, id, "done"); r[isDriver() ? "stars_rider" : "stars_driver"] = stars; }),
    report: (id, why, note) => say((d) => { const r = d.rides.find((o) => o.id === id), x = driverOf(d, r) || {}; d.reports.push({ id: "p" + d.n++, by: isDriver() ? "driver" : "student", why, note, at: iso(), from: r.from.name, to: r.to.name, driver: { id: x.id, name: x.name, tag: x.tag }, rider: { name: r.rider.name } }); }),
    history: () => say((d) => d.rides.filter((r) => r.who === "s1").reverse().map((r) => forStudent(d, r))),
    me: () => say((d) => { const { state, name, tag, note } = d.drivers[0]; return state === "none" ? { state, name: "", tag: "", note } : { state, name, tag, note }; }),
    allowed: () => say((d) => !shut(d)), open: () => say((d) => d.open), setOpen: (on) => say((d) => { d.open = !!on; return d.open; }), adult: () => say((d) => { d.adult = true; return true; }),
    testers: () => say((d) => d.testers), setTester: (id, on) => say((d) => { d.testers = d.testers.filter((x) => x.id !== id); const x = d.drivers.find((o) => o.id === id); if (on) d.testers.push({ id, name: x ? x.name : "Kavya Joshi", at: iso() }); }),
    apply: async ({ name, tag, papers = {} }) => { const l = {}; for (const k of ["licence", "registration", "insurance"]) { if (!papers[k]) throw fail("papers", "All three papers are needed."); l[k] = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(papers[k]); }); } return say((d) => { old(d); Object.assign(d.drivers[0], { name, tag, state: "waiting", note: "", asked_at: iso(), papers: l }); }); },
    paper: async (url) => (await fetch(url)).blob(), remind: () => say((d) => { const n = d.drivers.filter((x) => x.state === "papers").length; return { missing: n, told: n }; }),
    duty: (on, phone) => say((d) => { const m = d.drivers[0]; if (m.state !== "ok") throw fail("not_driver", "You are not approved. / अभी मंज़ूरी नहीं।"); Object.assign(m, { on, phone: on ? phone : null, at: now(), since: now() }); }),
    here: (p) => say((d) => { Object.assign(d.drivers[0], { lat: p.lat, lng: p.lng, heading: p.heading || 0, out: false, at: now() }); }),
    away: () => say((d) => { Object.assign(d.drivers[0], { out: true, at: now() }); }),
    watchDriver: watch(drv),
    answer: (id, yes) => say((d) => { const r = d.rides.find((o) => o.state === "searching" && o.offer && o.offer.id === id); if (!r) throw fail("gone", "This ride is gone. / यह सवारी चली गई।"); if (yes) Object.assign(r, { state: "accepted", driver: "d1", offer: null, accepted_at: iso() }); else { r.tried.push("d1"); r.offer = null; if (r.who === "bot") end(r, "nobody"); } }),
    arrived: (id) => say((d) => { Object.assign(get(d, id, "accepted"), { state: "arrived", arrived_at: iso() }); }),
    start: (id, code) => say((d) => { const r = get(d, id, "arrived"); if (now() < (r.locked || 0)) throw fail("locked", "Wait one minute."); if (code !== r.code) { r.wrong++; if (r.wrong >= 5) { r.wrong = 0; r.locked = now() + 60e3; throw fail("locked", "Wait one minute."); } throw fail("wrong_code", "Wrong code."); } r.state = "riding"; r.started_at = iso(); }),
    end: (id) => say((d) => { end(get(d, id, "riding"), "done"); d.drivers[0].rides++; }),
    today: () => say((d) => ({ rides: d.rides.filter((r) => r.driver === "d1").reverse().map((r) => forDriver(d, r)) })),
    drivers: () => say((d) => d.drivers.filter((x) => x.state !== "none")),
    decide: (id, to, note) => say((d) => { const x = d.drivers.find((o) => o.id === id); x.state = to === "no" ? "none" : to; x.note = note || ""; if (to !== "ok") x.on = false; }),
    reports: () => say((d) => d.reports), closeReport: (id) => say((d) => { d.reports = d.reports.filter((r) => r.id !== id); }),
  };

  // The phone's position: the driver's follows the ride by road, the student stands at the library.
  const car = { id: "me", lat: 29.0265, lng: 79.4872 }; let seen = false;
  const spot = () => {
    if (GPS === "outside") return [28.6139, 77.209];
    if (ROLE() !== "driver") { const p = geo && geo.popular.find((o) => o.label === "Library"); return p ? geo.toLL(p.x + 20, p.z + 20) : [29.0225, 79.489]; }
    const d = load(), r = d.rides.find((o) => o.driver === "d1" && ["accepted", "riding"].includes(o.state)); if (!seen && d.drivers[0].at) { car.lat = d.drivers[0].lat; car.lng = d.drivers[0].lng; } seen = true;
    if (r) drive(car, r.state === "accepted" ? r.from : r.to, 1); return [car.lat, car.lng];
  };
  const fix = () => { const [latitude, longitude] = spot(); return { coords: { latitude, longitude, accuracy: GPS === "rough" ? 400 : 8, speed: null, heading: null } }; };
  const give = (ok, bad) => { if (GPS === "no") bad({ code: 1 }); else if (GPS === "off") bad({ code: 2 }); else ok(fix()); };
  TT.fakeGps = { state: async () => (GPS === "no" ? "denied" : "granted"), getCurrentPosition: (ok, bad) => setTimeout(() => give(ok, bad), 200), watchPosition: (ok, bad) => { setTimeout(() => give(ok, bad), 200); return setInterval(() => give(ok, bad), 1000); }, clearWatch: (id) => clearInterval(id) };
})();
