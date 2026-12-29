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
    const way = (r, tap) => { const t = tap ? "button" : "div"; return `<div class="tt-way"><${t} data-a="from"><small>From</small><b>${esc(r.from ? r.from.name : "Choose where you stand")}</b></${t}><${t} data-a="to"><small>To</small><b>${esc(r.to.name)}</b></${t}></div>`; };
    const driver = (r) => (r.driver ? `<div class="tt-who"><span class="tt-face" aria-hidden="true">${esc(first(r.driver.name)[0].toUpperCase())}</span><span><b>${esc(first(r.driver.name))}</b><small>${r.driver.rating ? `★ ${Number(r.driver.rating).toFixed(1)}` : "New here"}</small></span><span class="tt-plate">${esc(r.driver.tag)}</span></div>` : "");
    const help = (r, cancel) => `<div class="tt-act">${cancel ? '<button class="stop" data-a="cancel">Cancel</button>' : ""}<button data-a="report">Report a problem</button></div>`;
    const code = (r, on) => (r.code ? `<div class="tt-code${on ? " on" : ""}"><span>${on ? "Tell the driver this start code" : "Start code. Tell it when you get in."}</span><strong>${esc(r.code)}</strong></div>` : "");
    const row = (id, icon, b, s = "") => `<li><button data-a="${id}">${icon}<span><b>${esc(b)}</b>${s ? `<small>${esc(s)}</small>` : ""}</span></button></li>`;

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
      S.step = "home"; u.middlePin(false); map.setRoute(null);
      const recent = (kept.get("places") || []).slice(0, 2);
      if (!signed()) { u.draw("login", `<h2>Get a tuk-tuk</h2><p>Say where to. The nearest free driver comes to you.</p><a class="tt-big" href="../app/#home">Log in</a><p class="tt-cash">${CASH}</p><div class="tt-foot"><button data-a="driver" lang="hi">ड्राइवर? / Driver?</button></div>`, acts); return; }
      if (S.closed) { u.draw("closed", `<h2>Ride booking opens soon</h2><p>Drivers can already sign up. When it opens, you say where to, and the nearest free one comes to you.</p><p class="tt-cash">${CASH}</p><div class="tt-act"><button data-a="look">Check again</button></div><div class="tt-foot"><button data-a="driver" lang="hi">ड्राइवर? / Driver?</button></div>`, acts); return; }
      u.draw("home" + JSON.stringify(recent), `<p class="tt-free"><i></i><span data-free></span></p><button class="tt-where" data-a="where">${I.find}Where to?</button><ul class="tt-rows">${recent.map((p, i) => row("r" + i, I.past, p.name)).join("")}${geo.popular.filter((p) => !recent.some((q) => q.name === p.name)).slice(0, 3 - Math.min(2, recent.length)).map((p) => row("p" + geo.popular.indexOf(p), I.place, p.label, p.label === p.name ? "" : p.name)).join("")}</ul><div class="tt-foot"><button data-a="driver" lang="hi">ड्राइवर? / Driver?</button></div>`,
        { ...acts, ...Object.fromEntries(recent.map((p, i) => ["r" + i, () => goTo(p)])), ...Object.fromEntries(geo.popular.map((p, i) => ["p" + i, () => goTo(u.place(p.x, p.z, p.name))])) });
    }
    function moveMap() {
      const from = edit === "from"; map.setRoute(null); u.middlePin(true, from); u.unmark("free", "me");
      u.draw("map" + edit + S.rough, `<h2>${from ? "Where should the driver come?" : "Where to?"}</h2>${S.rough && from ? `<p class="err">Your position is only exact to about ${S.rough} m here.</p>` : ""}<p>Move the map until the pin is ${from ? "where you stand" : "at the right place"}.</p><div class="tt-cash" data-mid></div><button class="tt-big" data-a="here">${from ? "Come here" : "Go here"}</button><div class="tt-act"><button data-a="search">Search instead</button><button data-a="home">Back</button></div>`, acts);
    }
    function check() {
      u.middlePin(false);
      const w = S.from ? geo.route(...u.xz(S.from), ...u.xz(S.to)) : null;
      map.setRoute(w && w.p); if (w) { S.m = w.m; pins(S.from, S.to); }
      u.draw("check" + JSON.stringify([S.from, S.to]), `<h2>${S.from ? "Check your ride" : "Where are you?"}</h2>${way(S, true)}${S.from ? "" : `<div class="tt-act"><button data-a="gps">Use my position</button></div>`}<div class="tt-pick4" role="group" aria-label="How many people"><span>People</span>${[1, 2, 3, 4].map((n) => `<button data-a="n${n}" aria-pressed="${S.people === n}">${n}</button>`).join("")}</div>${S.from ? '<p class="tt-facts"><span data-long></span><span data-drivers></span></p>' : ""}<p class="tt-cash">${CASH}</p>${S.from ? '<button class="tt-big" data-a="ask">Ask for a tuk-tuk</button>' : ""}<div class="tt-foot"><button data-a="home">Back</button></div>`, acts);
    }
    function ride(r) {
      const st = r.state, k = `${r.id}/${st}/${r.driver ? r.driver.tag : ""}/${r.code || ""}`;
      if (st === "searching") u.draw(k, `<h2>Looking for a tuk-tuk</h2><p>The nearest free driver is asked first, then the next. This takes up to 3 minutes.</p><div class="tt-look"><i></i></div><p class="tt-facts"><span data-since></span></p>${way(r)}<div class="tt-act"><button class="stop" data-a="stop">Cancel</button></div>`, acts);
      else if (st === "accepted") u.draw(k, `<div class="tt-head"><h2>${esc(first(r.driver && r.driver.name))} is coming<small data-away></small></h2><div class="tt-min"><span data-min></span><small data-unit></small></div></div>${driver(r)}${code(r)}<p class="tt-facts">${esc(r.from.name)} → ${esc(r.to.name)}</p>${help(r, true)}`, acts);
      else if (st === "arrived") u.draw(k, `<h2>Your tuk-tuk is here<small>Check the number, then get in.</small></h2>${driver(r)}${code(r, true)}${help(r, true)}`, acts);
      else if (st === "riding") u.draw(k, `<div class="tt-head"><h2>On the way<small>to ${esc(r.to.name)}</small></h2><div class="tt-min"><span data-min></span><small data-unit></small></div></div>${driver(r)}<p class="tt-cash">${CASH}</p><p class="dim">In danger? Tap 112 at the top.</p><div class="tt-act" data-late hidden><button data-a="over">We are there</button></div>${help(r)}`, acts);
      else if (st === "done") { u.draw(k, `<h2>You are there</h2><p class="tt-cash">Pay the driver in cash.</p><h3 style="text-align:center">How was the ride${r.driver ? " with " + esc(first(r.driver.name)) : ""}?</h3><div class="tt-stars"></div><button class="tt-big" data-a="rate">Done</button><div class="tt-foot"><button data-a="report">Report a problem</button></div>`, acts); const b = u.$(".tt-stars"); if (b && !b.children.length) u.stars(b, (n) => { S.stars = n; }); }
      else if (st === "nobody") u.draw(k, `<h2>No driver took the ride</h2><p>Nobody is free just now. You can ask again, or start from a busier place, such as a market or a gate.</p><button class="tt-big" data-a="again">Ask again</button><div class="tt-act"><button data-a="change">Change places</button><button data-a="close">Close</button></div>`, acts);
      else if (st === "cancelled") { const who = r.cancelled_by, by = who && who !== "student"; u.draw(k, `<h2>${who === "driver" ? "The driver cancelled" : who === "team" ? "The team ended this ride" : who === "time" ? "The ride did not start" : "Ride cancelled"}</h2>${by && r.why ? `<p class="tt-cash" lang="hi">${esc(r.why)}</p>` : ""}<p>${who === "time" ? "Nothing happened for an hour, so it was closed. You pay nothing." : by ? "Sorry. You pay nothing. Ask again and the next driver is asked." : "You pay nothing."}</p>${by ? '<button class="tt-big" data-a="again">Ask again</button>' : ""}<div class="tt-act">${by ? '<button data-a="report">Report a problem</button>' : ""}<button data-a="close">Close</button></div>`, acts); }
      // The map follows the ride.
      if (st === "searching") { u.unmark("from", "to"); map.setRoute(null); pins(r.from, null, "seek"); }
      else if (OPEN.has(st)) { u.unmark("from", "to", "car"); pins(r.from, r.to); if (S.routed !== k) { S.routed = k; follow(); } }
      else { u.unmark(); map.setRoute(null); }
    }
    const pins = (a, b, cls = "") => { const p = (id, q, c, tag) => { if (!q) { u.mark(id, null); return; } const [x, z] = u.xz(q); u.mark(id, { kind: "pin", cls: c, x, z, tag }); }; p("from", a, "from " + cls, a && S.state !== "arrived" ? a.name : ""); p("to", b, "", b && b.name); };
    const goal = (r) => (r.state === "riding" ? r.to : r.from), car = () => S.ride && S.ride.driver && S.ride.driver.lat != null ? S.ride.driver : null;
    function follow() {
      const r = S.ride, c = car(); if (!r) return;
      const a = c ? u.xz(c) : u.xz(r.from), b = u.xz(goal(r));
      map.setRoute(r.state === "arrived" || (r.state === "accepted" && !c) ? null : geo.route(...a, ...b).p);
      if (!map.userMoved()) map.fit([a, b]);
    }

    // --- Lines that change every second ---
    function paint() {
      if (S.step === "map") { const m = map.middle(); u.text("[data-mid]", geo.placeName(m.x, m.z)); }
      const r = inRide() ? S.ride : null, now = Date.now();
      if (!r) {
        u.text("[data-free]", S.free == null ? "Tuk-tuks on campus" : S.free ? `${S.free} free tuk-tuk${S.free === 1 ? "" : "s"} on campus` : "No tuk-tuk is free just now"); const f = u.$(".tt-free"); if (f) f.classList.toggle("none", S.free === 0);
        if (S.step === "check" && S.from) { u.text("[data-long]", `${TT.metres(S.m)}, about ${S.quote && S.quote.minutes ? S.quote.minutes : TT.etaMin(S.m, 0)} min`); u.text("[data-drivers]", !S.quote ? "" : S.quote.drivers ? (S.quote.wait ? `nearest ${S.quote.wait} min away` : `${S.quote.drivers} free`) : "No driver free now, you can still ask"); }
        return;
      }
      if (r.state === "searching") { const s = Math.max(0, Math.round((now - Date.parse(r.asked_at)) / 1000)); u.text("[data-since]", `Asked ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} ago`); }
      const late = u.$("[data-late]"); if (late) late.hidden = !(now - Date.parse(r.started_at) > 300e3);   // a driver who forgot to end it
      const c = car();
      if (["accepted", "arrived", "riding"].includes(r.state)) {
        if (c) {
          const [x, z] = u.xz(c), age = c.at ? (now - Date.parse(c.at)) / 1000 : 0, d = u.road(c, goal(r)), old = age > 45;
          u.mark("car", { kind: "tuk", cls: old ? "old" : "mine", x, z, heading: c.heading, ms: 4500, tag: old ? "Last seen " + agoText(age) : r.driver.tag });
          u.text("[data-min]", old ? "?" : d < 60 ? "Now" : TT.etaMin(d, 0)); u.text("[data-unit]", old || d < 60 ? "" : "min");
          u.text("[data-away]", old ? `No new position for ${agoText(age).replace(" ago", "")}` : `${TT.metres(d)} away`);
          const step = Math.round(x / 40) + "," + Math.round(z / 40); if (S.at !== step) { S.at = step; follow(); }
        } else { u.mark("car", null); u.text("[data-min]", ""); u.text("[data-unit]", ""); u.text("[data-away]", "Waiting for the driver's position"); }
      }
    }
    const netLine = () => u.net(navigator.onLine !== false && S.live ? "" : inRide() ? "No internet. This is the last we know. Your ride goes on." : "No internet. You can ask when it is back.");
    async function nearby() {
      if (!R.nearby || !signed() || document.hidden || inRide() || S.closed || S.step === "map") return;
      lastFree = Date.now();
      try { const l = await R.nearby(); if (S.gone || inRide()) return; S.free = l.length; u.unmark("me", "from", "to"); if (S.step === "home") l.forEach((t, i) => { const [x, z] = u.xz(t); u.mark("free" + i, { kind: "spot", x, z, ms: 1500 }); }); paint(); } catch { /* shown next time */ }
    }

    // --- Doing things ---
    const me = (p) => u.mark("me", { kind: "me", x: p.x, z: p.z, tag: "You" });
    async function locate(quiet) {
      const p = await u.locate(quiet); if (S.gone) return null;
      me(p); S.rough = p.acc > 150 ? Math.round(p.acc / 50) * 50 : 0; S.mine = p;
      if (!S.rough) S.from = u.place(p.x, p.z, "", true);
      return p;
    }
    const startMap = (which) => { edit = which; const p = which === "from" ? S.from || S.mine : S.to, xz = p ? (p.lat ? u.xz(p) : [p.x, p.z]) : [-330, -250]; S.step = "map"; show(); map.focus({ x: xz[0], z: xz[1], dist: 700 }); paint(); };
    async function goTo(p) {
      S.to = p; S.quote = null;
      if (!S.from) { try { const at = await locate(); if (at && S.rough) { startMap("from"); return; } } catch (e) { search("from", e.say); return; } }
      review();
    }
    async function review() {
      if (!S.to) { S.step = "home"; show(); return; }
      if (S.from && Math.hypot(...u.xz(S.from).map((v, i) => v - u.xz(S.to)[i])) < 80) { search("to", "That is where you already are. Choose another place."); return; }
      S.step = "check"; show(); if (S.from) { map.fit([u.xz(S.from), u.xz(S.to)]); try { S.quote = await R.quote({ from: S.from, to: S.to, people: S.people }); if (!S.gone) paint(); } catch { /* the map knows distance and minutes itself */ } }
    }
    async function ask() {
      const ride = await u.grown(() => R.ask({ from: S.from, to: S.to, people: S.people })); if (!ride) return;
      kept.set("places", [S.to, ...(kept.get("places") || []).filter((p) => p.name !== S.to.name)].slice(0, 5));
      S.step = "home"; news(ride, { live: true });
    }
    const close = () => { if (S.ride) kept.set("closed", S.ride.id); S.from = S.mine && !S.rough ? S.from : null; S.to = null; S.step = "home"; S.routed = ""; show(); nearby(); aim(true); };
    const reuse = () => { S.from = { ...S.ride.from }; S.to = { ...S.ride.to }; S.people = S.ride.people || 1; };
    const acts = {
      where: () => search("to"), to: () => search("to"), from: () => search("from"), search: () => search(edit), home: () => { S.step = "home"; S.to = null; show(); nearby(); aim(true); },
      driver: () => { location.hash = "#driver"; },
      gps: (b) => u.once(b, () => locate().then((p) => { if (!p) return; if (S.rough) startMap("from"); else review(); })),
      here: () => { const m = map.middle(), p = u.place(m.x, m.z, "", edit === "from"); if (edit === "from") { S.from = p; S.rough = 0; } else S.to = p; if (S.to && !S.from) goTo(S.to); else review(); },
      ask: (b) => u.once(b, async () => { try { await ask(); } catch (e) { if (e.code === "busy") { const r = await R.mine(); if (r) { news(r); return; } } if (e.code === "closed") { S.closed = true; show(); return; } throw e; } }),
      look: (b) => u.once(b, gate), over: (b) => u.once(b, () => R.end(S.ride.id)),
      stop: (b) => u.once(b, () => R.cancel(S.ride.id, "")),
      cancel: async () => { const id = S.ride.id, v = await u.reasons("Cancel the ride?", ["I do not need it any more", "The wait is too long", "Wrong place", "The driver asked me to cancel", "Something else"], { yes: "Cancel the ride", no: "Keep the ride", cls: "stop" }); if (v) try { await R.cancel(id, v.why); } catch (e) { u.fail(e); } },
      report: () => u.report(S.ride),
      rate: (b) => u.once(b, async () => { if (S.stars) await R.rate(S.ride.id, S.stars, ""); close(); if (S.stars) u.toast("Thank you."); }),
      again: (b) => u.once(b, async () => { reuse(); kept.set("closed", S.ride.id); await ask(); }), change: () => { reuse(); kept.set("closed", S.ride.id); review(); }, close,
      ...Object.fromEntries([1, 2, 3, 4].map((n) => ["n" + n, () => { S.people = n; for (let i = 1; i < 5; i++) u.$(`[data-a=n${i}]`).setAttribute("aria-pressed", i === n); }])),
    };

    // Search: popular first, then every place on campus. The names come from the map, so nothing is sent anywhere.
    const plain = (s) => s.toLowerCase().replace(/bhavan|hostel/g, "bhawan").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    function search(which, note = "") {
      const from = which === "from", all = geo.places.map((p) => { const o = geo.popular.find((q) => q.name === p.name); return { ...p, key: plain(p.name + " " + (o ? o.label : "")), label: o && o.label !== p.name ? o.label : "" }; });
      let done = false;
      u.page(from ? "Where are you?" : "Where to?", `${note ? `<p class="tt-cash" role="alert" style="margin:0 0 10px">${esc(note)}</p>` : ""}<div class="tt-field">${I.find}<input type="search" placeholder="Bhawan, college or place" autocomplete="off" enterkeyhint="search" aria-label="Search places"${from ? "" : " autofocus"}></div><ul class="tt-rows">${from ? `<li><button data-gps>${I.aim}<span><b>My position now</b></span></button></li>` : ""}<li><button data-map>${I.map}<span><b>Choose on the map</b></span></button></li></ul><div class="list"><ul class="tt-rows" data-l></ul></div>`, (n) => {
        const input = n.querySelector("input"), ul = n.querySelector("[data-l]"), take = (fn) => { done = true; n.close(); setTimeout(fn, 0); };
        const fill = () => {
          const q = plain(input.value), recent = from || q ? [] : (kept.get("places") || []).map((p) => ({ ...p, old: true })), pop = geo.popular.map((p) => all.find((o) => o.name === p.name));
          const l = q ? all.filter((p) => q.split(" ").every((w) => p.key.includes(w))).sort((a, b) => b.key.startsWith(q) - a.key.startsWith(q)) : [...recent, ...pop.filter((p) => !recent.some((o) => o.name === p.name)), ...all.filter((p) => !pop.includes(p) && !recent.some((o) => o.name === p.name))];
          ul.replaceChildren(...l.slice(0, 80).map((p) => { const li = u.el(`<li><button>${p.old ? I.past : I.place}<span><b>${esc(p.label || p.name)}</b>${p.label ? `<small>${esc(p.name)}</small>` : ""}</span></button></li>`); li.firstChild.onclick = () => take(() => { const v = p.old ? { lat: p.lat, lng: p.lng, name: p.name } : u.place(p.x, p.z, p.name, from); if (from) { S.from = v; S.rough = 0; if (S.to) review(); else { S.step = "home"; show(); } } else goTo(v); }); return li; }));
          if (!l.length) ul.append(u.el('<li><p class="dim">No place with that name. Choose it on the map.</p></li>'));
        };
        input.oninput = fill; fill();
        n.querySelector("[data-map]").onclick = () => take(() => startMap(which));
        if (from) n.querySelector("[data-gps]").onclick = () => take(() => locate().then((p) => { if (!p) return; if (S.rough) startMap("from"); else review(); }).catch((e) => { if (e.say) u.toast(e.say); if (S.to) { S.step = "check"; show(); } }));
      }).then(() => { if (!done && S.to && S.step !== "map") { S.step = "check"; show(); } });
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
      try { const p = await locate(quiet); if (!p) return; if (inRide()) { u.mark("me", null); return; } if (S.step === "check" && S.to) review(); else map.focus({ x: p.x, z: p.z, dist: S.step === "map" ? 700 : 1400 }); } catch (e) { if (!quiet && e.say) u.toast(e.say); }
    }

    async function gate() { const ok = signed() ? await u.allowed() : null; if (S.gone || ok == null) return; if (S.closed !== !ok) { S.closed = !ok; if (S.closed) { S.step = "home"; u.unmark("free"); } if (S.known) show(); if (ok) nearby(); } }

    u.wait(); gate();
    stopWatch = signed() ? R.watch(news) : null; if (!stopWatch) { S.known = true; show(); }
    nearby(); aim(true);
    return {
      S, past, aim: () => aim(false), look: () => { if (S.step === "check" && S.from && S.to) map.fit([u.xz(S.from), u.xz(S.to)]); else if (inRide()) { if (S.ride.state === "searching") { const [x, z] = u.xz(S.ride.from); map.focus({ x, z, dist: 900 }); } else if (OPEN.has(S.ride.state)) follow(); } },
      net: show, tick() { if (!S.known && Date.now() - born > 3400) { show(); } if (Date.now() - lastFree > 15e3) nearby(); paint(); netLine(); u.layout(); },
      stop() { S.gone = true; if (stopWatch) stopWatch(); },
    };
  };
})();
