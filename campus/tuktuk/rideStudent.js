/* The student's side of a tuk-tuk ride: where to, ask, wait, ride, stars. What is on screen follows from the ride that the
   server gives (TT.rides.watch), so a reload or a second phone shows the same thing. Without a ride: home, map, check. */
(() => {
  "use strict";
  const TT = (window.TukTuk = window.TukTuk || {});
  const CASH = "Cash. Agree on the fare with the driver.", OPEN = new Set(["searching", "accepted", "arrived", "riding"]);
  const clock = (t) => new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const agoText = (s) => (s < 60 ? `${Math.max(1, Math.round(s))} s ago` : `${Math.round(s / 60)} min ago`);
  const first = (s) => String(s || "The driver").split(" ")[0];

  TT.studentRide = (u) => {
    const { geo, map, esc } = u, R = TT.rides, I = TT.icons, kept = TT.kept;
    const S = { step: "home", from: null, to: null, people: 1, quote: null, ride: null, known: false, live: true, free: null, gone: false, stars: 0, state: "" };
    let edit = "to", stopWatch = null, born = Date.now(), lastFree = 0;
    const shut = () => kept.get("closed") || "", inRide = () => S.ride && (OPEN.has(S.ride.state) || S.ride.id !== shut());
    const signed = () => !R.signedIn || R.signedIn();

    // --- What the server says ---
    function news(ride, { live = true, known = live } = {}) {
      if (S.gone) return;
      const old = S.ride;
      if (!known && !ride && signed()) ride = kept.get("ride");   // no internet since the page opened: the last known state, and the bar says so
      S.live = live; S.ride = ride; S.known = true;
      if (ride && OPEN.has(ride.state)) kept.set("ride", ride); else if (known) kept.set("ride", null);
      if (ride && ride.state !== S.state && old && old.id === ride.id) {
        if (ride.state === "accepted") { TT.sound.buzz([200, 100, 200]); TT.sound.beep([660, 880]); }
        if (ride.state === "arrived") { TT.sound.buzz([400, 150, 400, 150, 400]); TT.sound.beep([880, 660, 880, 660, 880]); }
        if (ride.state === "cancelled" || ride.state === "nobody") TT.sound.buzz([500]);
      }
      if (ride && (!old || old.id !== ride.id || old.state !== ride.state)) S.stars = 0;
      S.state = ride ? ride.state : "";
      show();
    }

    // --- Screens ---
    const driver = (r, plate) => (r.driver ? `<div class="tt-who"><span class="tt-face" aria-hidden="true">${esc(first(r.driver.name)[0].toUpperCase())}</span><span><b>${esc(first(r.driver.name))}</b><small>${r.driver.rating ? `★ ${Number(r.driver.rating).toFixed(1)}` : "New here"} · Tuk-tuk</small></span>${plate ? `<span class="tt-plate">${esc(r.driver.tag)}</span>` : ""}</div>` : "");
    const plate = (r) => (r.driver ? `<div class="tt-plate xl">${esc(r.driver.tag)}</div>` : "");
    const help = (cancel) => `<div class="tt-quiet">${cancel ? '<button class="stop" data-a="cancel">Cancel</button>' : ""}<button data-a="report">Report a problem</button></div>`;
    const code = (r, on) => (r.code ? `<div class="tt-code${on ? " on" : ""}"><span>${on ? "Tell the driver this start code" : "Start code. Tell it when you get in."}</span><strong aria-label="${esc([...String(r.code)].join(" "))}">${[...String(r.code)].map((c) => `<i>${esc(c)}</i>`).join("")}</strong></div>` : "");
    const row = (id, icon, b, s = "", far = "") => `<li><button data-a="${id}"><em>${icon}</em><span><b>${esc(b)}</b>${s ? `<small>${esc(s)}</small>` : ""}</span>${far ? `<span class="far">${far}</span>` : ""}</button></li>`;
    // How far a place is by road from where the ride starts, or "" while that is not known.
    let farKey = "", farTo = null;
    const far = (x, z) => { const f = S.from ? u.xz(S.from) : S.mine ? [S.mine.x, S.mine.z] : null; if (!f) return ""; const k = f.map(Math.round).join(); if (k !== farKey) { farKey = k; farTo = geo.distancesFrom(...f); } return TT.metres(farTo(x, z)); };

    function show() {
      if (S.gone) return;
      netLine();
      const r = inRide() ? S.ride : null;
      if (!S.known && Date.now() - born < 3500) { u.wait(); return; }
      if (r) { if (S.step !== "home") { S.step = "home"; u.middlePin(false); } ride(r); paint(); return; }
      u.unmark("free", "me");
      if (S.closed) home(); else if (S.step === "map") moveMap(); else if (S.step === "check" && S.to) check(); else home();
      paint();
    }
    function home() {
      S.step = "home"; u.middlePin(false); map.setRoute(null); if (S.mine) me(S.mine);
      const recent = (kept.get("places") || []).slice(0, 2);
      if (!signed()) { u.draw("login", `<h2>Get a tuk-tuk</h2><p>Say where to. The nearest free driver comes to you.</p><a class="tt-big" href="../app/#home">Log in</a><p class="tt-cash">${CASH}</p><div class="tt-foot"><button data-a="driver" lang="hi">ड्राइवर? / Driver?</button></div>`, acts); return; }
      if (S.closed) { u.draw("closed", `<h2>Tuk-tuk booking is not open yet</h2><p>Drivers can already sign up. When it opens, you say where to, and the nearest free one comes to you.</p><p class="tt-cash">${CASH}</p><div class="tt-act"><button data-a="look">Check again</button></div><div class="tt-foot"><button data-a="driver" lang="hi">ड्राइवर? / Driver?</button></div>`, acts); return; }
      u.draw("home" + !!S.out + JSON.stringify([recent, S.from || S.mine]), `${S.out ? '<p class="tt-cash" style="margin-top:0 !important"><b>You are outside Pantnagar.</b> Rides run only on the campus. You can still book one from a place there.</p>' : ""}<button class="tt-where" data-a="where">${I.find}Where to?<i>${I.clock}Now</i></button><ul class="tt-rows">${recent.map((p, i) => row("r" + i, I.clock, p.name, "", far(...u.xz(p)))).join("")}${geo.popular.filter((p) => !recent.some((q) => q.name === p.name)).slice(0, 3 - Math.min(2, recent.length)).map((p) => row("p" + geo.popular.indexOf(p), I.place, p.label, p.label === p.name ? "" : p.name, far(p.x, p.z))).join("")}</ul><div class="tt-foot"><p class="tt-free"><i></i><span data-free></span></p><button data-a="driver" lang="hi">ड्राइवर? / Driver?</button></div>`,
        { ...acts, ...Object.fromEntries(recent.map((p, i) => ["r" + i, () => goTo(p)])), ...Object.fromEntries(geo.popular.map((p, i) => ["p" + i, () => goTo(u.place(p.x, p.z, p.name))])) });
    }
    function moveMap() {
      const from = edit === "from"; map.setRoute(null); u.middlePin(true, from); u.unmark("free", "me");
      u.draw("map" + edit + S.rough, `<h2>${from ? "Confirm your pickup" : "Where to?"}</h2>${S.rough && from ? `<p class="err">Your position is only exact to about ${S.rough} m here.</p>` : ""}<p>${from ? "Move the map until the pin is where the driver should stop." : "Move the map until the pin is at the right place."}</p><button class="tt-cash" data-a="search" style="display:flex;align-items:center;gap:12px;width:100%;min-height:58px;border:0;text-align:left">${I.place.replace("<svg", '<svg width="24" height="24" style="flex:none"')}<span data-mid></span></button><button class="tt-big" data-a="here">${from ? "Confirm pickup" : "Go here"}</button>`, acts);
    }
    function check() {
      u.middlePin(false); u.mark("me", null);
      S.way = geo.route(...u.xz(S.from), ...u.xz(S.to)); S.m = S.way.m; map.setRoute(S.way, u.xz(S.to));
      u.draw("check" + JSON.stringify([S.from, S.to]), `<div class="tt-car">${I.side}<span><b>Tuk-tuk</b><small>1 to 4 people<br>${TT.metres(S.m)}</small></span><span class="r"><b data-long></b><small data-drivers></small></span></div><p class="tt-cash">${CASH}</p><div class="tt-pick4" role="group" aria-label="How many people"><span>People</span>${[1, 2, 3, 4].map((n) => `<button data-a="n${n}" aria-pressed="${S.people === n}">${n}</button>`).join("")}</div><button class="tt-big" data-a="ask">Ask for a tuk-tuk</button>`, acts);
    }
    function ride(r) {
      const st = r.state, k = `${r.id}/${st}/${r.driver ? r.driver.tag : ""}/${r.code || ""}`;
      if (st === "searching") u.draw(k, `<h2>Looking for a tuk-tuk</h2><div class="tt-look"><i></i></div><p><b>${esc(r.from.name)} → ${esc(r.to.name)}</b></p><p class="dim">The nearest free driver is asked first, then the next. This takes up to 3 minutes. <span data-since></span></p><div class="tt-quiet"><button class="stop" data-a="stop">Cancel</button></div>`, acts);
      else if (st === "accepted") u.draw(k, `<h2><span data-pick></span><small data-away></small></h2>${plate(r)}<div class="tt-more">${driver(r)}${code(r)}${help(true)}</div>`, acts);
      else if (st === "arrived") u.draw(k, `<h2>Your tuk-tuk is here<small>Check the number, then get in.</small></h2>${plate(r)}${code(r, true)}<div class="tt-more">${driver(r)}${help(true)}</div>`, acts);
      else if (st === "riding") u.draw(k, `<h2><span data-eta></span><small data-on>${esc(r.to.name)}</small></h2><div class="tt-bar2" role="progressbar" aria-label="How far the ride is" aria-valuemin="0" aria-valuemax="100"><i></i></div><div class="tt-more">${driver(r, true)}<p class="tt-cash">${CASH}</p><div class="tt-act" data-late hidden><button data-a="over">We are there</button></div>${help()}</div>`, acts);
      else if (st === "done") { u.draw(k, `<h2>You are there</h2><p class="tt-cash">${CASH}</p><h3 style="text-align:center">How was the ride${r.driver ? " with " + esc(first(r.driver.name)) : ""}?</h3><div class="tt-stars"></div><button class="tt-big" data-a="rate">Done</button>${help()}`, acts); const b = u.$(".tt-stars"); if (b && !b.children.length) u.stars(b, (n) => { S.stars = n; }); }
      else if (st === "nobody") u.draw(k, `<h2>No driver took the ride</h2><p>Nobody is free just now. You can ask again, or start from a busier place, such as a market or a gate.</p><button class="tt-big" data-a="again">Ask again</button><div class="tt-act"><button data-a="change">Change places</button><button data-a="close">Close</button></div>`, acts);
      else if (st === "cancelled") { const who = r.cancelled_by, by = who && who !== "student"; u.draw(k, `<h2>${who === "driver" ? "The driver cancelled" : who === "team" ? "The team ended this ride" : who === "time" ? "The ride did not start" : "Ride cancelled"}</h2>${by && r.why ? `<p class="tt-cash" lang="hi">${esc(r.why)}</p>` : ""}<p>${who === "time" ? "Nothing happened for an hour, so it was closed. You pay nothing." : by ? "Sorry. You pay nothing. Ask again and the next driver is asked." : "You pay nothing."}</p>${by ? '<button class="tt-big" data-a="again">Ask again</button>' : ""}<div class="tt-act">${by ? '<button data-a="report">Report a problem</button>' : ""}<button data-a="close">Close</button></div>`, acts); }
      // The map follows the ride.
      if (st === "searching") { u.unmark("from"); map.setRoute(null); const [x, z] = u.xz(r.from); u.mark("from", { kind: "pin", cls: "from seek", x, z }); if (S.routed !== k) { S.routed = k; u.layout(); home2(); } }
      else if (OPEN.has(st)) { u.unmark("from", "to", "car"); if (S.routed !== k) { S.routed = k; if (st === "riding") S.whole = geo.route(...u.xz(r.from), ...u.xz(r.to)).m; follow(true); } }
      else { u.unmark(); map.setRoute(null); }
    }
    const home2 = () => { const [x, z] = u.xz(S.ride.from); map.focus({ x, z, dist: 900 }); };
    // A bubble at each end of the way: minutes and name. The upper one stands above its point and the lower one below, so they never meet.
    function ends(a, b, lead) {
      const [ax, az] = a, [bx, bz] = u.xz(b), up = az < bz;
      if (lead) u.mark("from", { kind: "end", cls: up ? "up" : "dn", x: ax, z: az, tag: lead.tag, lead: lead.min ? `${lead.min}<small>min</small>` : "" });
      u.mark("to", { kind: "end", cls: "goal " + (up ? "dn" : "up"), x: bx, z: bz, tag: b.name });
    }
    const goal = (r) => (r.state === "riding" ? r.to : r.from), car = () => S.ride && S.ride.driver && S.ride.driver.lat != null ? S.ride.driver : null;
    function follow(force) {
      const r = S.ride, c = car(); if (!r) return;
      const a = c ? u.xz(c) : u.xz(r.from), g = goal(r), b = u.xz(g), w = r.state === "arrived" || (r.state === "accepted" && !c) ? null : geo.route(...a, ...b);
      map.setRoute(w, b);
      if (r.state === "arrived") { u.mark("to", null); u.mark("from", null); } else { u.mark("from", null); u.mark("to", { kind: "end", cls: (r.state === "riding" ? "goal " : "") + (b[1] < a[1] ? "up" : "dn"), x: b[0], z: b[1], tag: Math.hypot(a[0] - b[0], a[1] - b[1]) < 130 ? "" : g.name }); }
      if (force || !map.userMoved()) map.fit(w ? pts(w, b) : [a, b]);
    }
    const pts = (w, b) => { const l = [b]; for (let i = 0; i < w.p.length; i += 2) l.push([w.p[i], w.p[i + 1]]); return l; };

    // --- Lines that change every second ---
    function paint() {
      if (S.step === "map") { const m = map.middle(); u.text("[data-mid]", geo.placeName(m.x, m.z)); }
      const r = inRide() ? S.ride : null, now = Date.now();
      if (!r) {
        u.text("[data-free]", S.free == null ? "Tuk-tuks on campus" : S.free ? `${S.free} free tuk-tuk${S.free === 1 ? "" : "s"} on campus` : "No tuk-tuk is free now"); const f = u.$(".tt-free"); if (f) f.classList.toggle("none", S.free === 0);
        if (S.step === "check" && S.from) { const q = S.quote, wait = q && q.drivers && q.wait ? q.wait : 0; u.text("[data-long]", `${q && q.minutes ? q.minutes : TT.etaMin(S.m, 0)} min`); u.text("[data-drivers]", !q ? "" : q.drivers ? `${q.drivers} free` : "none free now"); ends(u.xz(S.from), S.to, { min: wait, tag: wait ? "to pickup" : S.from.name }); }
        return;
      }
      if (r.state === "searching") { const s = Math.max(0, Math.round((now - Date.parse(r.asked_at)) / 1000)); u.text("[data-since]", `Asked ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} ago`); }
      const late = u.$("[data-late]"); if (late) late.hidden = !(now - Date.parse(r.started_at) > 300e3);   // a driver who forgot to end it
      const c = car();
      if (["accepted", "arrived", "riding"].includes(r.state)) {
        if (c) {
          const [x, z] = u.xz(c), age = c.at ? (now - Date.parse(c.at)) / 1000 : 0, d = u.road(c, goal(r)), old = age > 45, mute = age > 15 && S.live, gap = agoText(age).replace(" ago", "");
          u.mark("car", { kind: "tuk", cls: old ? "old" : "mine", x, z, heading: c.heading, ms: 4500, tag: old ? "Last seen " + agoText(age) : r.driver.tag });
          const min = TT.etaMin(d, 0);
          u.text("[data-pick]", old ? "Pick-up soon" : d < 60 ? "Pick-up now" : `Pick-up in ${min} min`);
          u.text("[data-away]", !S.live ? "Last known position" : mute ? `No signal from the driver's phone for ${gap}. Your ride goes on.` : `${TT.metres(d)} away`);
          u.text("[data-eta]", old ? "On the way" : d < 60 ? "Arriving now" : "Arrival " + new Date(now + min * 60e3).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }));
          u.text("[data-on]", S.live && mute ? `No signal from the driver's phone for ${gap}. Your ride goes on.` : r.to.name);
          const bar = u.$(".tt-bar2"); if (bar) { const v = Math.max(3, Math.min(100, Math.round(100 * (1 - d / Math.max(1, S.whole || d))))); bar.firstChild.style.width = v + "%"; bar.setAttribute("aria-valuenow", v); }
          const step = Math.round(x / 40) + "," + Math.round(z / 40); if (S.at !== step) { S.at = step; follow(); }
        } else { u.mark("car", null); u.text("[data-pick]", "Pick-up soon"); u.text("[data-eta]", "On the way"); u.text("[data-on]", S.live ? "No signal from the driver's phone. Your ride goes on." : r.to.name); u.text("[data-away]", S.live ? "No signal from the driver's phone. Your ride goes on." : "Last known position"); }
      }
    }
    const netLine = () => u.net(navigator.onLine !== false && S.live ? "" : inRide() ? "No internet. This is the last we know. Your ride goes on." : "No internet. You can ask when it is back.");
    async function nearby() {
      if (!R.nearby || !signed() || document.hidden || inRide() || S.closed || S.step === "map") return;
      lastFree = Date.now();
      try { const l = await R.nearby(); if (S.gone || inRide()) return; S.free = l.length; u.unmark("me", "from", "to"); if (S.step === "home" || S.step === "check") l.forEach((t, i) => { const [x, z] = u.xz(t); u.mark("free" + i, { kind: "spot", x, z, ms: 1500 }); }); paint(); } catch { /* shown next time */ }
    }

    // --- Doing things ---
    const me = (p) => u.mark("me", { kind: "me", x: p.x, z: p.z, tag: "You" });
    async function locate(quiet) {
      let p; try { p = await u.locate(quiet); } catch (e) { if (e.out && !S.gone) { if (S.from && S.from === S.auto) S.from = null; S.out = true; S.mine = null; u.mark("me", null); } throw e; }
      if (S.gone) return null;
      S.out = false; me(p); S.rough = p.acc > 150 ? Math.round(p.acc / 50) * 50 : 0; S.mine = p;
      if (!S.rough) S.from = S.auto = u.place(p.x, p.z, "", true);
      return p;
    }
    const startMap = (which) => { edit = which; const p = which === "from" ? S.from || S.mine : S.to, xz = p ? (p.lat ? u.xz(p) : [p.x, p.z]) : [-330, -250]; S.step = "map"; show(); u.layout(); map.focus({ x: xz[0], z: xz[1], dist: 520 }); paint(); };
    // The pin for a pickup stands on a road that a tuk-tuk can use: when the map comes to rest, it moves the last metres by itself.
    const snap = () => { if (S.step !== "map" || edit !== "from") return; const m = map.middle(), q = geo.nearestRoad(m.x, m.z, 300, true); if (q && q.d > 2) map.focus({ x: q.x, z: q.z }); paint(); };
    async function goTo(p) {
      S.to = p; S.quote = null;
      if (!S.from) { try { if (!(await locate())) return; } catch (e) { choose("from", e.say); return; } }
      startMap("from");
    }
    async function review() {
      if (!S.to) { S.step = "home"; show(); return; }
      if (!S.from) { choose("from"); return; }
      if (Math.hypot(...u.xz(S.from).map((v, i) => v - u.xz(S.to)[i])) < 80) { choose("to", "That is where you already are. Choose another place."); return; }
      S.step = "check"; show(); u.layout(); frame(); try { S.quote = await R.quote({ from: S.from, to: S.to, people: S.people }); if (!S.gone) paint(); } catch { /* the map knows distance and minutes itself */ }
    }
    const frame = () => map.fit(pts(S.way, u.xz(S.to)));
    async function ask() {
      const ride = await u.grown(() => R.ask({ from: S.from, to: S.to, people: S.people })); if (!ride) return;
      kept.set("places", [S.to, ...(kept.get("places") || []).filter((p) => p.name !== S.to.name)].slice(0, 5));
      S.step = "home"; news(ride, { live: true });
    }
    const close = () => { if (S.ride) kept.set("closed", S.ride.id); S.from = S.mine && !S.rough ? S.from : null; S.to = null; S.step = "home"; S.routed = ""; show(); nearby(); aim(true); };
    const reuse = () => { S.from = { ...S.ride.from }; S.to = { ...S.ride.to }; S.people = S.ride.people || 1; };
    const acts = {
      where: () => choose("to"), search: () => choose(edit), home: () => { S.step = "home"; S.to = null; show(); nearby(); aim(true); },
      driver: () => { location.hash = "#driver"; },
      here: () => { const m = map.middle(), p = u.place(m.x, m.z, "", edit === "from"); if (edit === "from") { S.from = p; S.rough = 0; review(); } else goTo(p); },
      ask: (b) => u.once(b, async () => { try { await ask(); } catch (e) { if (e.code === "busy") { const r = await R.mine(); if (r) { news(r); return; } } if (e.code === "closed") { S.closed = true; show(); return; } throw e; } }),
      look: (b) => u.once(b, gate), over: (b) => u.once(b, () => R.end(S.ride.id)),
      stop: (b) => u.once(b, () => R.cancel(S.ride.id, "")),
      cancel: async () => { const id = S.ride.id, v = await u.reasons("Cancel the ride?", ["I do not need it any more", "The wait is too long", "Wrong place", "The driver asked me to cancel", "Something else"], { yes: "Cancel the ride", no: "Keep the ride", cls: "stop" }); if (v) try { await R.cancel(id, v.why); } catch (e) { u.fail(e); } },
      report: () => u.report(S.ride),
      rate: (b) => u.once(b, async () => { if (S.stars) await R.rate(S.ride.id, S.stars, ""); close(); if (S.stars) u.toast("Thank you."); }),
      again: (b) => u.once(b, async () => { reuse(); kept.set("closed", S.ride.id); await ask(); }), change: () => { reuse(); kept.set("closed", S.ride.id); review(); }, close,
      ...Object.fromEntries([1, 2, 3, 4].map((n) => ["n" + n, () => { S.people = n; for (let i = 1; i < 5; i++) u.$(`[data-a=n${i}]`).setAttribute("aria-pressed", i === n); }])),
    };

    // Both ends of the ride on one page. The list belongs to the line that is being written. The names come from the map, so nothing is sent anywhere.
    const plain = (s) => s.toLowerCase().replace(/bhavan|hostel/g, "bhawan").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    function choose(which, note = "") {
      const all = geo.places.map((p) => { const o = geo.popular.find((q) => q.name === p.name); return { ...p, key: plain(p.name + " " + (o ? o.label : "")), label: o && o.label !== p.name ? o.label : "" }; }), pop = geo.popular.map((p) => all.find((o) => o.name === p.name));
      let done = null, q = "";
      const field = (k, name, hint, v) => `<label><input type="search" data-f="${k}" aria-label="${name}" placeholder="${hint}" value="${esc(v ? v.name : "")}" autocomplete="off" enterkeyhint="search"${k === which ? " autofocus" : ""}></label>`;
      u.page("Your ride", `${note ? `<p class="tt-cash" role="alert" style="margin:0 0 10px !important">${esc(note)}</p>` : ""}<div class="tt-two">${field("from", "From", "Where are you?", S.from)}${field("to", "To", "Where to?", S.to)}</div><div class="list"><ul class="tt-rows" data-l style="margin:0"></ul></div>`, (n) => {
        const ul = n.querySelector("[data-l]"), take = (fn) => { done = fn; n.close(); }, input = (k) => n.querySelector(`[data-f=${k}]`);
        const li = (icon, b, s, right, fn, id = "") => { const x = u.el(`<li><button${id}><em>${icon}</em><span><b>${esc(b)}</b>${s ? `<small>${esc(s)}</small>` : ""}</span>${right ? `<span class="far">${right}</span>` : ""}</button></li>`); x.firstChild.onclick = fn; return x; };
        const pick = (p) => { const from = which === "from", v = p.old ? { lat: p.lat, lng: p.lng, name: p.name } : u.place(p.x, p.z, p.name, from); if (from) { S.from = v; S.rough = 0; if (S.to) take(() => startMap("from")); else { input("from").value = v.name; input("to").focus(); } } else take(() => goTo(v)); };
        const fill = () => {
          const from = which === "from", old = from || q ? [] : (kept.get("places") || []).map((p) => { const [x, z] = u.xz(p); return { ...p, x, z, old: true }; }), not = (p) => !old.some((o) => o.name === p.name);
          const l = q ? all.filter((p) => q.split(" ").every((w) => p.key.includes(w))).sort((a, b) => b.key.startsWith(q) - a.key.startsWith(q)) : [...old, ...pop.filter(not), ...all.filter((p) => !pop.includes(p) && not(p))];
          ul.replaceChildren(...(from ? [li(I.aim, "My position now", "", "", () => take(() => locate().then((p) => p && startMap("from")).catch((e) => choose("from", e.say))), " data-gps")] : []), ...l.slice(0, 80).map((p) => li(p.old ? I.clock : I.place, p.label || p.name, p.label ? p.name : "", from ? "" : far(p.x, p.z), () => pick(p), " data-place")), ...(l.length ? [] : [u.el('<li><p class="dim" style="margin:12px 0">No place with that name.</p></li>')]), li(I.map, "Set on the map", "", "", () => take(() => startMap(which)), " data-map"));
        };
        for (const i of n.querySelectorAll("[data-f]")) { i.onfocus = () => { i.select(); if (which === i.dataset.f) return; which = i.dataset.f; q = ""; fill(); }; i.oninput = () => { q = plain(i.value); fill(); ul.parentNode.scrollTop = 0; }; }
        fill();
      }).then(() => { if (done) done(); else show(); });
    }
    const WORD = { done: "Done", nobody: "No driver", cancelled: "Cancelled", searching: "Now", accepted: "Now", arrived: "Now", riding: "Now" };
    const past = () => u.page("Your rides", '<div class="list"><p class="dim">One moment…</p></div><p class="dim">Rides are deleted after 90 days.</p>', async (n) => {
      const box = n.querySelector(".list");
      try {
        if (!signed()) { box.innerHTML = "<p>Log in to see your rides.</p>"; return; }
        const l = await R.history();
        box.innerHTML = l.length ? `<ul class="tt-rows">${l.map((r, i) => `<li><button data-i="${i}">${I.past}<span><b>${esc(r.from.name)} → ${esc(r.to.name)}</b><small>${esc(clock(r.asked_at))}. ${WORD[r.state] || ""}${r.driver ? `. ${esc(first(r.driver.name))}, ${esc(r.driver.tag)}` : ""}</small></span></button></li>`).join("")}</ul>` : "<p>No rides yet.</p>";
        for (const b of box.querySelectorAll("[data-i]")) b.onclick = () => { const r = l[b.dataset.i]; u.card(`${esc(r.from.name)} → ${esc(r.to.name)}`, `<p>${esc(clock(r.asked_at))}. ${WORD[r.state] || ""}</p>${driver(r)}`, [["report", "Report a problem"], ["", "Close", "link"]]).then((v) => { if (v) u.report(r); }); };
      } catch (e) { box.innerHTML = `<p class="err" role="alert">${esc((e && e.say) || "That did not work.")}</p>`; }
    });
    // To the ride if there is one, otherwise to the person. `quiet`: never ask for permission.
    async function aim(quiet) {
      if (inRide()) { map.focus({ x: map.cam.x, z: map.cam.z }); if (car()) follow(); else { const [x, z] = u.xz(S.ride.from); map.focus({ x, z, dist: 900 }); } return; }
      if (quiet && (S.mine || (await u.gpsState()) !== "granted")) { if (S.mine && S.step === "home") map.focus({ x: S.mine.x, z: S.mine.z, dist: 1400 }); return; }
      try { const p = await locate(quiet); if (!p) return; if (inRide()) { u.mark("me", null); return; } if (S.step === "check" && S.to) frame(); else map.focus({ x: p.x, z: p.z, dist: S.step === "map" ? 520 : 1400 }); if (S.step === "map") snap(); else if (S.step === "home") show(); } catch (e) { if (S.gone) return; if (e.out && S.step === "home" && !inRide()) show(); if (!quiet && e.say) u.toast(e.say); }
    }

    async function gate() { const ok = signed() ? await u.allowed() : null; if (S.gone || ok == null) return; if (S.closed !== !ok) { S.closed = !ok; if (S.closed) { S.step = "home"; u.unmark("free"); } if (S.known) show(); if (ok) nearby(); } }

    u.wait(); gate();
    stopWatch = signed() ? R.watch(news) : null; if (!stopWatch) { S.known = true; show(); }
    nearby(); aim(true);
    return {
      S, past, aim: () => aim(false), rest: snap,
      // The round button at the left goes one step back first.
      back() { if (inRide() || S.step === "home") return false; if (S.step === "check") startMap("from"); else choose(edit); return true; },
      look: () => { if (S.step === "check" && S.from && S.to) frame(); else if (S.step === "home" && S.mine && !inRide()) map.focus({ x: S.mine.x, z: S.mine.z }); else if (inRide()) { if (S.ride.state === "searching") { home2(); } else if (OPEN.has(S.ride.state)) follow(); } },
      net: show, tick() { if (!S.known && Date.now() - born > 3400) { show(); } if (Date.now() - lastFree > 15e3) nearby(); paint(); netLine(); u.layout(); },
      stop() { S.gone = true; if (stopWatch) stopWatch(); },
    };
  };
})();
