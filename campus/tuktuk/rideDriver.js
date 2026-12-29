/* The driver's side of a tuk-tuk ride, Hindi first: ask to drive, on duty, an offer over the whole screen, the way to the student,
   start code, ride, cash. For a phone in a holder in bright sun: one large action at a time. The state comes from TT.rides. */
(() => {
  "use strict";
  const TT = (window.TukTuk = window.TukTuk || {});
  const CASH = "नकद। किराया छात्र से तय करें।<br>Cash. Agree on the fare with the student.", OPEN = new Set(["accepted", "arrived", "riding"]);
  const first = (s) => String(s || "छात्र").split(" ")[0], N = (n) => n + (n === 1 ? " सवारी / ride" : " सवारियाँ / rides");

  TT.driverRide = (u, opt) => {
    const { geo, map, esc } = u, R = TT.rides, I = TT.icons, kept = TT.kept;
    const S = { me: null, duty: false, offer: null, ride: null, phone: null, known: false, live: true, gone: false, fix: null, gps: "", awake: true, stars: 0, today: null, digits: "", msg: "", ended: "" };
    const phone = kept.get("phone") || Math.random().toString(36).slice(2, 12); kept.set("phone", phone);
    let stopWatch = null, watching = null, trail = null, offerEnd = 0, rung = 0, asking = false, wanted = false, refused = "", retry = 0;
    const signed = () => !R.signedIn || R.signedIn(), here = () => S.duty && (!S.phone || S.phone === phone), inRide = () => S.ride && (OPEN.has(S.ride.state) || (["done", "cancelled"].includes(S.ride.state) && S.ride.id !== kept.get("closed-d")));

    // --- What the server says ---
    async function who() {
      if (S.gone) return;
      if (!signed()) { show(); return; }
      try { S.me = await R.me(); S.off = false; } catch (e) { S.off = e.code === "offline"; if (e.code === "login") { S.out = true; } S.msg = u.say(e); if (!S.me) { show(); return; } }
      if (S.gone) return;
      if (S.me.state === "ok" && !stopWatch) { stopWatch = R.watchDriver(news); today(); }
      const ok = await u.allowed(); if (S.gone) return; if (ok != null) S.closed = !ok;
      if (S.me.state !== "ok") { if (stopWatch) { stopWatch(); stopWatch = null; } S.duty = false; S.offer = S.ride = null; work(); }
      show();
    }
    function news(v, { live = true, known = live } = {}) {
      if (S.gone) return;
      const old = S.ride, was = S.duty;
      S.live = live; S.known = true;
      if (!known && !v.ride && kept.get("ride-d")) v = { ...v, duty: true, ride: kept.get("ride-d") };
      S.duty = !!v.duty; S.phone = v.phone || null; S.ride = v.ride || null;
      if (S.ride && OPEN.has(S.ride.state)) kept.set("ride-d", S.ride); else if (known) kept.set("ride-d", null);
      const o = v.offer && v.offer.id !== refused ? v.offer : null;
      if (o && (!S.offer || S.offer.id !== o.id)) { offerEnd = Date.now() + o.left * 1000; rung = 0; }
      S.offer = o;
      if (S.ride && old && old.id === S.ride.id && old.state !== S.ride.state) { S.digits = S.msg = ""; if (S.ride.state === "cancelled") { TT.sound.buzz([600]); TT.sound.beep([440, 330]); } if (["done", "cancelled"].includes(S.ride.state)) today(); }
      if (was && !S.duty && wanted && known) { S.ended = "1"; wanted = false; who(); }
      if (S.duty) { S.ended = ""; wanted = here(); }
      work(); show();
    }
    const today = async () => { try { S.today = (await R.today()).rides; paint(); } catch { /* shown next time */ } };

    // --- The phone while on duty: position, screen on ---
    function work() {
      const on = here();
      TT.awake(on, (ok) => { if (S.awake !== ok) { S.awake = ok; paint(); } });
      if (on && watching == null && u.gps()) { S.gps = "find"; const G = u.gps(); watching = { G, id: G.watchPosition(fix, bad, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 }) }; }
      if (!on && watching) { watching.G.clearWatch(watching.id); watching = null; trail = null; S.fix = null; S.gps = ""; u.mark("car", null); }
      if (on && !u.gps()) S.gps = "none";
    }
    // Being outside has a sheet of its own; the rest is one line.
    const gps = (v) => { const other = (S.gps === "out") !== (v === "out"); S.gps = v; if (other) show(); else paint(); };
    // Phones also say "off" for a moment when they change from one source to another: only believed when nothing comes for four seconds.
    async function bad(e) {
      if (e.code === 2 && Date.now() - (S.heard || 0) < 10e3) { const was = S.heard; setTimeout(() => { if (!S.gone && watching && S.heard === was) gps("off"); }, 4000); return; }
      gps(e.code === 1 ? "no" : e.code === 2 ? "off" : S.gps === "out" || (S.fix && Date.now() - S.fix.t < 40e3) ? S.gps : "find");
      if (e.code === 1 && !asking && here()) { asking = true; const y = await u.gpsOff(); asking = false; if (watching) { watching.G.clearWatch(watching.id); watching = null; } if (y) work(); }
    }
    function fix(p) {
      const { latitude: lat, longitude: lng, accuracy: acc, speed, heading } = p.coords, now = Date.now(), firstOne = !S.fix; S.heard = now;
      if (geo.outside(lat, lng, acc)) {   // nobody is sent to where the driver was before
        S.fix = trail = null; u.mark("car", null); if (here()) R.away().catch(() => {}); gps("out"); return;
      }
      if (acc > 150 || !geo.inside(lat, lng)) { if (!S.fix || now - S.fix.t > 20e3) gps("rough"); return; }
      const [x, z] = geo.toXZ(lat, lng);
      // Phones give no heading at low speed: take it from the last point at least 8 m back, and keep it while standing still.
      let h = S.fix ? S.fix.heading : null, v = speed; if (!trail) trail = { x, z, t: now };
      const step = Math.hypot(x - trail.x, z - trail.z);
      if (v == null) v = step >= 8 ? step / Math.max(1, (now - trail.t) / 1000) : S.fix ? S.fix.speed : 0;
      if (step >= 8) { h = geo.headingOf(trail.x, trail.z, x, z); trail = { x, z, t: now }; }
      if (heading != null && !Number.isNaN(heading) && v > 1.5) h = heading;
      S.fix = { x, z, lat: +lat.toFixed(6), lng: +lng.toFixed(6), speed: Math.min(25, v || 0), heading: h == null ? null : Math.round(h), t: now }; gps("ok");
      const r = geo.nearestRoad(x, z, 25, true); u.mark("car", { kind: "tuk", cls: "mine", x: r ? r.x : x, z: r ? r.z : z, heading: h, ms: 1200, tag: "आप / You" });
      if (firstOne) look(true); else if (!map.userMoved()) look();
      // rides.js sends it when it is time: every 5 to 8 seconds, only while this page is on the screen.
      if (here()) R.here({ lat: S.fix.lat, lng: S.fix.lng, heading: S.fix.heading, speed: +S.fix.speed.toFixed(1) }).catch(() => {});
      paint();
    }
    async function duty(on) {
      if (!on) { const v = await u.card("ड्यूटी बंद करें?<small>Go off duty?</small>", "<p>छात्र आपको नहीं देखेंगे। / Students no longer find you.</p>", [["y", "ड्यूटी बंद करें <small>Go off duty</small>", "stop"], ["", "वापस / Back", "link"]]); if (!v) return; wanted = false; await R.duty(false, phone); S.duty = false; work(); show(); today(); return; }
      if (!u.gps()) { S.gps = "none"; u.toast("इस फ़ोन में GPS नहीं है। / This phone has no GPS."); return; }
      if (!(await u.askGps())) return;
      while ((await u.gpsState()) === "denied") if (!(await u.gpsOff())) return;
      S.ended = ""; wanted = true; try { if (!(await u.grown(async () => { await R.duty(true, phone); return true; }))) { wanted = false; return; } } catch (e) { wanted = false; if (e.code === "closed") { S.closed = true; show(); return; } if (e.code === "papers") { await who(); return; } throw e; } S.duty = true; S.phone = phone; S.known = true; work(); show();
    }

    // --- Screens ---
    const two = (hi, en) => `${hi}<small lang="en">${en}</small>`, act = (id, hi, en, cls = "") => `<button class="tt-big ${cls}" data-a="${id}">${hi} <small lang="en">${en}</small></button>`;
    const way = (r) => `<div class="tt-way"><div><small>यहाँ से / From</small><b>${esc(r.from.name)}</b></div><div><small>यहाँ तक / To</small><b>${esc(r.to.name)}</b></div></div>`;
    const rider = (r) => `<div class="tt-who"><span class="tt-face" aria-hidden="true">${esc(first(r.rider && r.rider.name)[0].toUpperCase())}</span><span><b>${esc(first(r.rider && r.rider.name))}</b><small>${r.rider && r.rider.rating ? `★ ${Number(r.rider.rating).toFixed(1)} · ` : ""}${r.people} लोग / ${r.people === 1 ? "person" : "people"}</small></span></div>`;
    const more = (stop) => `<div class="tt-quiet">${stop ? '<button class="stop" data-a="cancel">रद्द करें / Cancel</button>' : ""}<button data-a="report">शिकायत / Report</button></div>`;
    // A slide for the hand, and below it a plain button for those who cannot slide.
    const slide = (id, hi, en) => `<div class="tt-slide" data-slide="${id}" aria-hidden="true"><i>${I.go}</i><span>${hi}<small lang="en">${en}</small></span></div><div class="tt-foot" style="margin-bottom:0"><button data-a="${id}" aria-label="${hi} / ${en}">या यहाँ दबाएँ / or tap here</button></div>`;
    const strip = '<button class="tt-gps" data-a="gps"><i class="tt-dot"></i><span data-gps></span></button>';
    const student = TT.onlyDrives() ? '<div class="tt-foot"><button data-a="mine">मेरा खाता / My account</button></div>' : '<div class="tt-foot"><button data-a="student">छात्र हैं? / Student?</button></div>';

    function show() {
      if (S.gone) return;
      offer(); netLine(); top();
      const m = S.me;
      if (!signed() || S.out) { clear(); u.draw("login", `<h2>${two("टुक-टुक चलाएँ", "Drive a tuk-tuk")}</h2><p>पहले अपना खाता खोलें। मुफ़्त है।<br>First log in or make a driver's account. It is free.</p><a class="tt-big go" href="../app/#driver">लॉग इन करें <small lang="en">Log in</small></a>${student}`, acts); return; }
      if (!m) { if (S.off || S.msg) u.draw("retry" + S.msg, `<h2>${S.off ? two("इंटरनेट नहीं है", "No internet") : two("अभी नहीं खुला", "It did not open")}</h2><p>${S.off ? "डेटा या वाई-फ़ाई देखें। अपने आप फिर कोशिश होगी।<br>Check mobile data or Wi-Fi. It tries again by itself." : esc(S.msg)}</p>${act("again", "फिर कोशिश करें", "Try again")}`, acts); else u.wait(); return; }
      if (m.state === "none" || m.state === "papers") { clear(); apply(m); return; }
      if (m.state === "waiting") { clear(); u.draw("waiting" + m.tag, `<h2>${two("मंज़ूरी का इंतज़ार", "Waiting for approval")}</h2><div class="tt-who"><span><b>${esc(m.name)}</b></span><span class="tt-plate">${esc(m.tag)}</span></div><p>ऐप की टीम आपकी जानकारी और कागज़ देखेगी। मंज़ूरी मिलते ही यह पेज खुद बदल जाएगा।<br>The team checks your details and papers. This page changes by itself when you are approved.</p>${act("again", "अभी देखें", "Check now")}${student}`, acts); return; }
      if (m.state === "stopped") { clear(); u.draw("stopped" + m.note, `<h2>${two("आप अभी नहीं चला सकते", "You cannot drive just now")}</h2>${m.note ? `<p class="tt-cash">${esc(m.note)}</p>` : ""}<p>ऐप की टीम ने आपको रोका है। उनसे बात करें।<br>The team has stopped you. Please talk to them.</p>${student}`, acts); return; }
      if (!S.known) { u.wait(); return; }
      if (S.duty && !here()) { clear(); u.draw("other", `<h2>${two("ड्यूटी दूसरे फ़ोन पर चालू है", "On duty on another phone")}</h2><p>एक समय में एक ही फ़ोन चलता है।<br>Only one phone can be on duty at a time.</p>${act("take", "इस फ़ोन पर चलाएँ", "Use this phone", "go")}`, acts); return; }
      if (inRide()) { ride(S.ride); paint(); return; }
      if (!box) { map.setRoute(null); u.unmark("car"); }
      if (S.duty && S.gps === "out") u.draw("out", `${strip}<h2>${two("आप पंतनगर से बाहर हैं", "You are outside Pantnagar")}</h2><p>यहाँ सवारी नहीं मिलेगी। कैंपस में लौटते ही सवारी अपने आप आने लगेगी।<br>No rides come here. They begin again by themselves when you are back on the campus.</p><div class="tt-quiet"><button data-a="off">ड्यूटी बंद करें / Go off duty</button></div>`, acts);
      else if (S.duty) u.draw("duty", `${strip}<h2>${two("सवारी का इंतज़ार", "Waiting for a ride")}</h2><div class="tt-look"><i></i></div><p><b>यह पेज खुला रखें। / Keep this page open.</b></p><div class="tt-more"><p style="margin-top:2px">बंद करने पर या दूसरा ऐप खोलने पर सवारी नहीं मिलेगी।<br>If you close it or open another app, you get no rides.</p></div><p class="err" data-awake hidden>स्क्रीन को खुद चालू रखें: फ़ोन की Settings, Display, Screen timeout।<br>This phone cannot keep the screen on by itself. Set a long screen timeout.</p><button class="tt-gps bad" data-a="sound" data-sound hidden style="margin:12px 0 0">घंटी के लिए एक बार दबाएँ / Tap once to hear the bell</button><div class="tt-quiet"><button class="stop" data-a="off">ड्यूटी बंद करें / Go off duty</button></div>`, acts);
      else u.draw("off" + S.ended + !!S.closed, `${S.ended ? '<p class="tt-cash err" style="margin-top:0 !important">ड्यूटी बंद हो गई, क्योंकि जगह नहीं आ रही थी। / Duty ended because your position stopped.</p>' : ""}<div class="tt-who" style="margin:${S.ended ? "12px 0 0" : "0"}"><span><b>${esc(m.name)}</b></span><span class="tt-plate">${esc(m.tag)}</span></div>${S.closed ? '<p class="tt-cash">बुकिंग अभी शुरू नहीं हुई है। शुरू होने पर यहाँ हरा बटन आएगा।<br>Booking is not open yet. The green button comes here when it opens.</p>' : ""}<p><b>ड्यूटी पर यह पेज खुला रखें। / Keep this page open on duty.</b></p><p class="dim">छात्र नक्शे पर एक खाली टुक-टुक देखते हैं, बिना नाम के। नाम और नंबर उसी को दिखता है जिसकी सवारी आप लें।<br>Students see a free tuk-tuk on the map, without a name. Your name and number are shown only to the student whose ride you take.</p>${student}`, acts);
      paint();
    }
    const clear = () => { u.unmark(); map.setRoute(null); };
    // What lies over the map: the round button that begins duty, and the strip with the next place.
    function top() {
      const ok = signed() && !S.out && S.me && S.me.state === "ok" && S.known, r = ok && here() && S.ride && ["accepted", "riding"].includes(S.ride.state) ? S.ride : null;
      u.round(ok && !S.duty && !inRide() && !S.closed ? 'ड्यूटी<br>चालू करें<small lang="en">Go on duty</small>' : "", (b) => u.once(b, () => duty(true)));
      u.strip(r ? `<strong data-far>…</strong><span>${esc((r.state === "riding" ? r.to : r.from).name)}<small>${r.state === "riding" ? "छात्र को यहाँ उतारें / Drop the student here" : "छात्र यहाँ है / The student is here"}</small></span>` : "");
      const pill = u.$("[data-pill]"); pill.style.visibility = ok ? "" : "hidden"; if (S.today) pill.textContent = "आज / Today: " + S.today.filter((x) => x.state === "done").length;
    }
    // The three papers. Without all of them nobody can ask to drive, and who was let in before cannot go on duty.
    const PAPERS = [["licence", "ड्राइविंग लाइसेंस", "Driving licence"], ["registration", "गाड़ी के कागज़ (RC)", "Registration of the tuk-tuk"], ["insurance", "बीमा (इंश्योरेंस)", "Insurance"]], photos = {}, shown = {};
    function apply(m) {
      const old = m.state === "papers";
      u.draw("apply" + m.state + (m.note || ""), `<h2>${old ? two("ड्यूटी से पहले 3 कागज़ भेजें", "Send 3 papers before you go on duty") : two("टुक-टुक चलाना शुरू करें", "Start driving")}</h2>${m.note ? `<p class="tt-cash">${esc(m.note)}</p>` : ""}${old ? "<p>अब हर ड्राइवर के कागज़ ज़रूरी हैं। टीम की हाँ के बाद ड्यूटी चालू होगी।<br>Every driver now needs them. You can go on duty after the team says yes.</p>" : ""}<label>आपका नाम, जैसे लाइसेंस पर है / Your name, as on the licence<input name="name" maxlength="40" autocomplete="name"></label><label>टुक-टुक नंबर / Tuk-tuk number<input name="tag" maxlength="14" autocomplete="off" autocapitalize="characters" placeholder="UK06 TA 1234"></label><h3>तीनों की साफ़ फ़ोटो / A clear photo of each</h3>${PAPERS.map(([k, hi, en]) => `<label class="tt-paper" data-p="${k}"><img alt="" hidden><span><b>${hi}</b><small lang="en">${en}</small></span><em data-w></em><input type="file" accept="image/*" name="${k}" aria-label="${hi} / ${en}"></label>`).join("")}<p class="err" role="alert" data-e></p>${act("apply", "मंज़ूरी के लिए भेजें", "Send for approval", "go")}<p>कागज़ सिर्फ़ ऐप की टीम देखती है, छात्र नहीं। जब तक आप चलाते हैं, तब तक रखे जाते हैं। <a href="../privacy.html">प्राइवेसी</a><br>Only the team of the app sees the papers, students do not. They are kept while you drive. Students see your first name and number once a ride is agreed. <a href="../privacy.html">Privacy</a></p>${student}`, acts);
      const n = u.$("[name=name]"), t = u.$("[name=tag]"); if (!n || n.dataset.f) return;
      n.dataset.f = 1; n.value = m.name || kept.get("name") || ""; t.value = m.tag || opt.auto || kept.get("tag") || "";
      for (const [k] of PAPERS) {
        const box = u.$(`[data-p=${k}]`), mark = () => { box.classList.toggle("have", !!photos[k]); box.querySelector("[data-w]").textContent = photos[k] ? "✓ बदलें / Change" : "फ़ोटो डालें / Add photo"; const im = box.querySelector("img"); im.hidden = !shown[k]; if (shown[k]) im.src = shown[k]; };
        box.querySelector("input").onchange = async (e) => {
          const f = e.target.files[0]; e.target.value = ""; if (!f) return; const err = u.$("[data-e]"); err.textContent = "";
          try { const b = await small(f); photos[k] = b; if (shown[k]) URL.revokeObjectURL(shown[k]); shown[k] = URL.createObjectURL(b); mark(); } catch (x) { err.textContent = x.tiny ? "फ़ोटो बहुत छोटी है। साफ़ फ़ोटो लें। / The photo is too small. Take a clear one." : "यह फ़ोटो नहीं खुली। दूसरी चुनें। / This photo could not be read. Choose another."; }
        };
        mark();
      }
    }
    // Large enough to read the small print, small enough for a slow line. Drawing it anew also removes the place where it was taken.
    async function small(f) {
      const im = await createImageBitmap(f, { imageOrientation: "from-image" }); if (Math.max(im.width, im.height) < 500) throw Object.assign(new Error("small"), { tiny: true });
      for (let most = 1800, q = 0.82; ; most *= 0.8, q -= 0.06) {
        const k = Math.min(1, most / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
        const b = await new Promise((ok) => c.toBlob(ok, "image/jpeg", q)); if (!b) throw new Error("no picture"); if (b.size < 1500000 || most < 900) return b;
      }
    }
    function ride(r) {
      const st = r.state, k = `${r.id}/${st}`;
      if (st === "accepted") { u.draw(k, `${strip}<h2>${two("छात्र के पास जाएँ", "Go to the student")}</h2><div class="tt-more">${rider(r)}</div>${slide("arrived", "मैं पहुँच गया", "I have arrived")}<div class="tt-more">${more(true)}</div>`, acts); u.slide(u.$("[data-slide]"), () => R.arrived(r.id)); }
      else if (st === "arrived") { u.draw(k, `<h2>${two("छात्र से 4 अंक का कोड पूछें", "Ask the student for the 4-digit code")}</h2><div class="tt-dots" aria-live="polite" aria-label="कोड / Code">${"<i></i>".repeat(4)}</div><p class="err" role="alert" data-e style="text-align:center;min-height:1.4em;margin:0 0 8px"></p><div class="tt-keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-k="${n}">${n}</button>`).join("")}<span></span><button data-k="0">0</button><button data-k="x" aria-label="मिटाएँ / Delete">${I.back}</button></div>${rider(r)}${more(true)}`, acts); for (const b of u.sheet.querySelectorAll("[data-k]")) b.onclick = () => digit(b.dataset.k); }
      else if (st === "riding") { u.draw(k, `${strip}<h2>${two("सवारी चल रही है", "To " + esc(r.to.name))}</h2><div class="tt-more">${rider(r)}<p class="tt-cash">${CASH}</p></div>${slide("end", "सवारी पूरी हुई", "End the ride")}<div class="tt-more">${more()}</div>`, acts); u.slide(u.$("[data-slide]"), () => R.end(r.id)); }
      else if (st === "done") { u.draw(k, `<h2>${two("नकद लें", "Take the cash")}</h2><p class="tt-cash">${CASH}</p><h3 style="text-align:center">${esc(first(r.rider && r.rider.name))} कैसे थे? / How was the student?</h3><div class="tt-stars"></div>${act("rate", "हो गया, अगली सवारी", "Done, next ride", "go")}<div class="tt-foot"><button data-a="report">शिकायत / Report a problem</button></div>`, acts); const b = u.$(".tt-stars"); if (b && !b.children.length) { S.stars = 0; u.stars(b, (n) => { S.stars = n; }); } }
      else { const s = r.cancelled_by === "student", t = !s && r.cancelled_by !== "driver"; u.draw(k, `<h2>${t ? two("सवारी बंद हो गई", "The ride was closed") : s ? two("छात्र ने रद्द किया", "The student cancelled") : two("सवारी रद्द", "Ride cancelled")}</h2>${s && r.why ? `<p class="tt-cash" lang="en">${esc(r.why)}</p>` : ""}<p>${S.duty ? "आप ड्यूटी पर हैं, अगली सवारी आएगी।<br>You are still on duty. The next ride comes here." : ""}</p>${act("close", "ठीक है", "OK", "go")}${s ? '<div class="tt-foot"><button data-a="report">शिकायत / Report a problem</button></div>' : ""}`, acts); }
      if (!OPEN.has(st)) { map.setRoute(null); u.unmark("car"); return; }
      const g = st === "riding" ? r.to : r.from, [x, z] = u.xz(g); u.unmark("car", "goal"); if (st === "arrived") { u.mark("goal", null); map.setRoute(null); } else u.mark("goal", { kind: "end", cls: (st === "riding" ? "goal " : "") + (S.fix && z > S.fix.z ? "dn" : "up"), x, z });
      if (S.routed !== k) { S.routed = k; S.at = ""; look(true); }
    }
    function digit(k) {
      TT.sound.wake(); TT.sound.buzz(20); if (S.busy) return;
      S.digits = k === "x" ? S.digits.slice(0, -1) : (S.digits + k).slice(0, 4); const box = u.$(".tt-dots"); box.classList.remove("no"); [...box.children].forEach((d, i) => { d.textContent = S.digits[i] || ""; });
      if (k !== "x") u.$("[data-e]").textContent = "";
      if (S.digits.length < 4) return;
      S.busy = true; const id = S.ride.id;
      R.start(id, S.digits).then(() => { TT.sound.beep([660, 990]); }).catch((e) => {
        const b = u.$(".tt-dots"), t = u.$("[data-e]"); if (!b || !t) return; b.classList.add("no"); TT.sound.buzz([200, 100, 200]);
        t.textContent = e.code === "wrong_code" ? `गलत कोड। फिर पूछें। / Wrong code. Ask again.${e.left ? ` ${e.left} बार और / ${e.left} left` : ""}` : e.code === "locked" ? "पाँच बार गलत। एक मिनट रुकें। / Wrong five times. Wait one minute." : e.code === "offline" ? "इंटरनेट नहीं। फिर कोशिश करें। / No internet. Try again." : u.say(e) || "नहीं हुआ। / That did not work.";
        setTimeout(() => { S.digits = ""; const c = u.$(".tt-dots"); if (c) { c.classList.remove("no"); for (const d of c.children) d.textContent = ""; } }, 900);
      }).finally(() => { setTimeout(() => { S.busy = false; }, 900); });
    }

    // --- The offer covers everything, whatever was open ---
    let box = null;
    const offerMap = (o) => { const g = u.xz(o.from); map.setPadding(70, innerWidth > 760 ? 0 : innerHeight - box.getBoundingClientRect().top); map.fit(S.fix ? [[S.fix.x, S.fix.z], g] : [g]); };
    function offer() {
      const o = S.offer, left = Math.ceil((offerEnd - Date.now()) / 1000);
      if (!o || left <= 0 || !here() || (S.ride && OPEN.has(S.ride.state))) { if (box) { box.remove(); box = null; u.root.classList.remove("offering"); if (!inRide()) { u.mark("goal", null); map.setRoute(null); } u.layout(); look(true); } return; }
      if (!box || box.dataset.id !== String(o.id)) {
        if (box) box.remove();
        const d = S.fix ? u.road(S.fix, o.from) : null;
        box = u.el(`<section class="tt-offer" role="alertdialog" aria-modal="true" aria-label="नई सवारी / New ride"><div class="top"><button class="tt-x" data-a="no" aria-label="नहीं / Refuse">${I.x}</button><h2>${two("नई सवारी", "New ride")}</h2><div class="tt-ring"><svg viewBox="0 0 94 94" aria-hidden="true"><circle cx="47" cy="47" r="41" fill="none" stroke="var(--t-soft)" stroke-width="10"/><circle data-r cx="47" cy="47" r="41" fill="none" stroke="var(--t-ring,#0c6b43)" stroke-width="10" stroke-dasharray="257.600"/></svg><span data-s></span></div></div><div class="big">${d == null ? "?" : TT.etaMin(d, 0) + " मिनट"}<small>${d == null ? "" : TT.metres(d) + " · "}छात्र तक / to the student</small></div>${way(o)}<p><b>${o.km ? `${Number(o.km).toFixed(1)} km की सवारी / ride` : "सवारी / Ride"} · ${Number(o.people)} लोग / ${o.people === 1 ? "person" : "people"}</b><br>${esc(first(o.rider && o.rider.name))}${o.rider && o.rider.rating ? ` ★ ${Number(o.rider.rating).toFixed(1)}` : ""}</p><p><b>${CASH}</b></p>${act("yes", "हाँ, लूँगा", "Accept", "go")}</section>`);
        { const g = u.xz(o.from); u.mark("goal", { kind: "end", cls: S.fix && g[1] > S.fix.z ? "dn" : "up", x: g[0], z: g[1], tag: o.from.name }); map.setRoute(S.fix ? geo.route(S.fix.x, S.fix.z, ...g) : null, g); }
        box.dataset.id = o.id; u.root.append(box); u.root.classList.add("offering"); offerMap(o);
        const say = (yes) => async () => { TT.sound.wake(); const id = o.id; for (const b of box.querySelectorAll("button")) b.disabled = true; try { await R.answer(id, yes); refused = id; if (S.offer && S.offer.id === id) S.offer = null; } catch (e) { if (e.code === "offline") { u.toast("इंटरनेट नहीं। फिर दबाएँ। / No internet. Tap again."); if (box) for (const b of box.querySelectorAll("button")) b.disabled = false; return; } refused = id; S.offer = null; u.toast(e.code === "gone" ? "यह सवारी चली गई। / This ride is gone." : u.say(e) || "नहीं हुआ। / That did not work."); } show(); };
        box.querySelector("[data-a=yes]").onclick = say(true); box.querySelector("[data-a=no]").onclick = say(false); box.querySelector("[data-a=yes]").focus({ preventScroll: true });
      }
      box.querySelector("[data-s]").textContent = left; box.querySelector("[data-r]").style.strokeDashoffset = 257.6 * (1 - Math.min(1, left / 20));
      if (Date.now() - rung > 1900) { rung = Date.now(); TT.sound.beep([880, 1175, 880, 1175]); TT.sound.buzz([400, 150, 400, 150, 400]); }
    }

    // --- Lines that change every second ---
    const GPS = { ok: "जगह सही आ रही है / Position is good", find: "जगह खोज रहे हैं… / Looking for your position…", no: "लोकेशन की इजाज़त नहीं। यहाँ दबाएँ। / No permission for the position. Tap here.", off: "फ़ोन की लोकेशन बंद है। चालू करें। / Location is off on this phone. Switch it on.", rough: "जगह साफ़ नहीं। खुले आसमान के नीचे जाएँ। / Position not exact. Go under open sky.", out: "पंतनगर से बाहर / Outside Pantnagar", none: "इस फ़ोन में GPS नहीं है। / This phone has no GPS." };
    function paint() {
      if (S.gone) return;
      const old = S.fix && Date.now() - S.fix.t > 600e3 && S.gps === "ok", g = u.$(".tt-gps[data-a=gps]"); if (g) { const bad = !["ok", "find"].includes(S.gps) || !!old; g.classList.toggle("bad", bad); g.hidden = !bad && inRide(); u.text("[data-gps]", old ? "GPS रुक गया है। फ़ोन को खुले में रखें। / GPS has stopped." : GPS[S.gps] || GPS.find); }
      const a = u.$("[data-awake]"), s = u.$("[data-sound]"); if (a) a.hidden = S.awake; if (s) s.hidden = TT.sound.ready();
      top();
      if (!S.fix) u.text("[data-far]", "…");
      const r = S.ride; if (!r || !S.fix || !["accepted", "riding"].includes(r.state)) return;
      const to = r.state === "riding" ? r.to : r.from, d = u.road(S.fix, to); u.text("[data-far]", d < 40 ? "यहीं / Here" : TT.metres(d));
      const at = Math.round(S.fix.x / 40) + "," + Math.round(S.fix.z / 40); if (S.at !== at) { S.at = at; map.setRoute(geo.route(S.fix.x, S.fix.z, ...u.xz(to)), u.xz(to)); }
    }
    const netLine = () => u.net(navigator.onLine === false || !S.live ? (inRide() ? "इंटरनेट नहीं। सवारी चलती रहेगी। / No internet. The ride goes on." : "इंटरनेट नहीं। नई सवारी नहीं आएगी। / No internet. No new rides come.") : "");
    function look(force) {
      if (box && S.offer) { offerMap(S.offer); return; }
      const f = S.fix, r = S.ride && OPEN.has(S.ride.state) ? S.ride : null; if (!f && !r) return;
      if (f && r && r.state !== "arrived") { if (force || !map.userMoved()) map.fit([[f.x, f.z], u.xz(r.state === "riding" ? r.to : r.from)]); } else { const [x, z] = f ? [f.x, f.z] : u.xz(r.from); map.focus(force ? { x, z, dist: 900 } : { x, z }); }
    }

    // --- Doing things ---
    const done = async () => { kept.set("closed-d", S.ride.id); S.routed = ""; S.at = ""; show(); look(true); };
    const acts = {
      again: (b) => u.once(b, who), student: () => { location.hash = "#student"; }, mine: () => { location.href = "../app/#me"; }, on: (b) => u.once(b, () => duty(true)), off: (b) => u.once(b, () => duty(false)), take: (b) => u.once(b, () => duty(true)), sound: () => { TT.sound.beep(); setTimeout(paint, 200); },
      gps: async () => { if (["no", "off"].includes(S.gps) && !asking) { asking = true; const y = await u.gpsOff(); asking = false; if (y) { if (watching) { watching.G.clearWatch(watching.id); watching = null; } work(); } } },
      apply: (b) => u.once(b, async () => { const n = u.$("[name=name]").value.trim(), t = u.$("[name=tag]").value.trim().toUpperCase().replace(/\s+/g, " "), e = u.$("[data-e]"); if ((n.match(/\p{L}/gu) || []).length < 3) { e.textContent = "अपना पूरा नाम लिखें। / Write your full name."; return; } if (!/^(?=.*\d)[A-Z0-9 -]{4,14}$/.test(t)) { e.textContent = "टुक-टुक का नंबर लिखें, जैसे UK06 TA 1234। / Write the number of the tuk-tuk."; return; } const gone = PAPERS.filter(([k]) => !photos[k]); if (gone.length) { e.textContent = `अभी बाकी है: ${gone.map((x) => x[1]).join(", ")} / Still missing: ${gone.map((x) => x[2].toLowerCase()).join(", ")}.`; return; } e.textContent = "भेज रहे हैं… / Sending…"; try { if (!(await u.grown(async () => { await R.apply({ name: n, tag: t, papers: photos }); return true; }))) return; } finally { e.textContent = ""; } kept.set("name", n); kept.set("tag", t); for (const [k] of PAPERS) { if (shown[k]) URL.revokeObjectURL(shown[k]); delete photos[k]; delete shown[k]; } await who(); }),
      arrived: (b) => u.once(b, () => R.arrived(S.ride.id)),
      end: async (b) => { const id = S.ride.id, v = await u.card(two("सवारी पूरी हुई?", "End the ride?"), `<p class="tt-cash">${CASH}</p>`, [["y", "हाँ, पहुँच गए <small>Yes, we are there</small>", "go"], ["", "नहीं / Not yet", "link"]]); if (v) u.once(b, () => R.end(id)); },
      cancel: async () => { const id = S.ride.id, v = await u.reasons(two("सवारी रद्द करें?", "Cancel the ride?"), ["छात्र नहीं मिला / I cannot find the student", "टुक-टुक खराब है / My tuk-tuk broke down", "बहुत दूर है / Too far", "किराया तय नहीं हुआ / No agreement on the fare", "कुछ और / Something else"], { yes: "रद्द करें <small>Cancel the ride</small>", no: "वापस / Back", cls: "stop" }); if (v) try { await R.cancel(id, v.why); } catch (e) { u.fail(e); } },
      report: () => u.report(S.ride), close: done, rate: (b) => u.once(b, async () => { if (S.stars) await R.rate(S.ride.id, S.stars, ""); await done(); }),
    };
    const past = () => u.page("आज की सवारियाँ / Today", '<div class="list"><p>एक मिनट… / One moment…</p></div>', async (n) => {
      const b = n.querySelector(".list"); try { const l = (await R.today()).rides; b.innerHTML = l.length ? `<h3>${N(l.filter((r) => r.state === "done").length)}</h3><ul class="tt-rows">${l.map((r, i) => `<li><button data-i="${i}">${I.past}<span><b>${esc(r.from.name)} → ${esc(r.to.name)}</b><small>${new Date(r.asked_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })} · ${r.state === "done" ? "पूरी / Done" : r.state === "cancelled" ? "रद्द / Cancelled" : "अभी / Now"}</small></span></button></li>`).join("")}</ul>` : "<p>आज अभी कोई सवारी नहीं। / No rides yet today.</p>"; for (const x of b.querySelectorAll("[data-i]")) x.onclick = () => u.report(l[x.dataset.i]); } catch (e) { b.innerHTML = `<p class="err" role="alert">${esc((e && e.say) || "नहीं हुआ। / That did not work.")}</p>`; }
    });

    u.wait(); who();
    return {
      S, past, look: () => look(), net: () => { if (navigator.onLine !== false && S.off) who(); netLine(); },
      aim() { if (S.fix || S.ride) look(true); else u.toast("पहले ड्यूटी चालू करें। / Go on duty first."); },
      tick() { offer(); paint(); netLine(); u.layout(); if (Date.now() - retry > ((S.me && S.me.state) === "waiting" ? 20e3 : 6e3) && signed() && (!S.me || S.me.state === "waiting" || (S.closed && Date.now() - retry > 30e3))) { retry = Date.now(); who(); } },
      seen(on) { if (!on) { S.hid = Date.now(); return; } work(); if (here() && S.hid && Date.now() - S.hid > 20e3) u.toast("पेज बंद था, इसलिए जगह रुक गई थी। इसे खुला रखें। / Your position stopped while this page was away. Keep it open.", 8000); },
      stop() { S.gone = true; if (stopWatch) stopWatch(); if (watching) watching.G.clearWatch(watching.id); TT.awake(false); if (box) box.remove(); u.root.classList.remove("offering"); },
    };
  };
})();
