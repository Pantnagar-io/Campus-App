/* The owner's page for tuk-tuk rides: open or close booking, let drivers in, stop them, read reports. For admins only; checked again by the server behind
   TT.rides (../tuktuk/rides.js). The rides themselves are on ../tuktuk/. */
(() => {
  "use strict";
  const A = (window.CampusApp = window.CampusApp || {}), C = A.cloud;
  A.rideScreens = ({ S, $, app, page, esc, ul, toast }) => {
    const here = () => location.hash, day = (t) => (t ? new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "");
    // Phone alerts can only open a screen of the app.
    S.ride = () => location.replace("../tuktuk/#student"); S.drive = () => location.replace("../tuktuk/#driver");
    S.rides = async () => {
      if (!(C.on && C.session && C.profile && C.profile.ready && C.profile.admin)) { location.replace("#home"); return; }
      const at = here(), R = (window.TukTuk || {}).rides; page("Tuk-tuk rides", '<div data-box><p class="dim">Loading…</p></div>', "#dashboard");
      if (!R) { $("[data-box]").innerHTML = "<p>Ride booking is not switched on yet.</p>"; return; }
      const draw = async () => {
        let l, r, on, tests, owner = false; try { [l, r, on, tests, owner] = await Promise.all([R.drivers(), R.reports(), R.open ? R.open() : true, R.testers ? R.testers() : [], C.teamMe().then((m) => !!(m && m.owner)).catch(() => false)]); } catch (e) { if (here() !== at) return; $("[data-box]").innerHTML = `<p class="err" role="alert">${esc((e && e.say) || "That did not work. Try again.")}</p><button class="btn main" style="min-height:58px" data-again>Try again</button>`; $("[data-again]").onclick = draw; return; }
        if (here() !== at) return;
        const of = (s) => l.filter((d) => d.state === s), note = '<label>Note to the driver <small>(they can read it)</small><input data-note style="min-height:58px" maxlength="200" autocomplete="off"></label>';
        const papers = (d) => (d.papers ? `<button class="btn" style="min-height:58px;width:100%" data-papers>See the 3 papers</button><div data-pics></div>` : "");
        const card = (d, acts, more = "") => `<article class="pane" data-d="${esc(d.id)}"><h3>${esc(d.name)}</h3><p><b>${esc(d.tag)}</b></p>${more}${papers(d)}${note}<div class="acts">${acts}</div></article>`;
        $("[data-box]").innerHTML = `${R.setOpen ? `<article class="pane"><h3>Booking is ${on ? "open" : "closed"}</h3><p>${on ? "Every student can ask for a ride. Closing it lets rides that have begun go on, and takes drivers off duty." : "Only the owner and the testers below can ask or drive. Everybody else reads that it opens soon."}</p>${owner ? `<div class="acts"><button class="btn ${on ? "stop" : "main"}" style="min-height:58px" data-open>${on ? "Close booking" : "Open booking for everyone"}</button></div>` : `<p class="dim">Only the owner can ${on ? "close" : "open"} it.</p>`}</article>` : ""}<p>A driver gets rides only after your yes. Open the papers first: the name, the number of the tuk-tuk, and that no date is over. The app does not check them with the transport office.</p>
          <h2>Waiting for your yes</h2>${of("waiting").map((d) => card(d, '<button class="btn main" style="min-height:58px" data-to="ok" data-first disabled>Open the papers first</button><button class="btn stop" style="min-height:58px" data-to="no">No</button>', d.asked_at ? `<p class="dim">Asked on ${day(d.asked_at)}</p>` : "")).join("") || "<p>Nobody is waiting.</p>"}
          ${of("papers").length ? `<h2>Papers missing</h2><p>They cannot go on duty until all three have come and you have said yes.</p><button class="btn main" style="min-height:58px" data-remind>Send them an alert</button>${of("papers").map((d) => card(d, '<button class="btn stop" style="min-height:58px" data-to="stopped">Stop this driver</button>')).join("")}` : ""}
          <h2>Reports</h2>${r.map((x) => `<article class="pane" data-r="${esc(x.id)}"><h3>${esc(x.why)}</h3>${x.note ? `<p>${esc(x.note)}</p>` : ""}<p class="dim">From the ${x.by === "driver" ? "driver" : "student"}, ${day(x.at)}. ${esc(x.from)} to ${esc(x.to)}.<br>Driver: ${esc((x.driver && x.driver.name) || "none yet")}${x.driver && x.driver.tag ? `, ${esc(x.driver.tag)}` : ""}. Student: ${esc((x.rider && x.rider.name) || "")}.</p><label>What you did <small>(only for the team)</small><input data-note style="min-height:58px" maxlength="200" autocomplete="off"></label><div class="acts"><button class="btn main" style="min-height:58px" data-close>Answered</button></div></article>`).join("") || "<p>No open reports.</p>"}
          <h2>Drivers</h2>${of("ok").map((d) => card(d, '<button class="btn stop" style="min-height:58px" data-to="stopped">Stop this driver</button>', `<p class="dim">${d.on ? "On duty now" : "Off duty"}, ${Number(d.rides) || 0} rides${d.rating ? `, ★ ${Number(d.rating).toFixed(1)}` : ""}</p>`)).join("") || "<p>No drivers yet.</p>"}
          ${of("stopped").length ? `<h2>Stopped</h2>${of("stopped").map((d) => card(d, '<button class="btn main" style="min-height:58px" data-to="ok">Let them drive again</button>', d.note ? `<p class="dim">${esc(d.note)}</p>` : "")).join("")}` : ""}${R.setTester ? `<h2>Testers</h2><p>They can try rides while booking is closed. They meet only each other and you.</p>${tests.length ? ul(tests.map((t) => `<li><div class="row"><b>${esc(t.name)}</b><button class="btn stop" style="min-height:58px" data-untest="${esc(t.id)}">Remove</button></div></li>`).join("")) : ""}<label>Add a driver or a public person<input type="search" data-find style="min-height:58px" autocomplete="off" placeholder="Name"></label><div data-found></div>` : ""}<p class="dim">The app knows no fare: student and driver agree on it, in cash.</p>`;
        const op = $("[data-open]"); if (op) op.onclick = async () => { if (!op.dataset.sure) { op.dataset.sure = 1; op.textContent = "Tap again"; return; } op.disabled = true; try { await R.setOpen(!on); toast("Saved"); if (here() === at) await draw(); } catch (e) { op.disabled = false; toast((e && e.say) || "That did not work. Try again."); } };
        const rem = $("[data-remind]"); if (rem) rem.onclick = async () => { rem.disabled = true; try { const v = await R.remind(); rem.textContent = v.told ? "Alert sent" : "No phone takes alerts"; toast(v.told === v.missing ? `Sent to ${v.told}` : `Sent to ${v.told} of ${v.missing}. The others see it when they open the tuk-tuk page.`); } catch (e) { rem.disabled = false; toast((e && e.say) || "That did not work. Try again."); } };
        const NAMES = { licence: "Driving licence", registration: "Registration", insurance: "Insurance" };
        for (const b of app.querySelectorAll("[data-papers]")) b.onclick = async () => {
          const art = b.closest("article"), d = l.find((x) => x.id === art.dataset.d), box = art.querySelector("[data-pics]"); b.disabled = true; b.textContent = "Loading…";
          try {
            const urls = await Promise.all(Object.keys(NAMES).map(async (k) => [k, URL.createObjectURL(await R.paper(d.papers[k]))])); if (!box.isConnected) { urls.forEach(([, x]) => URL.revokeObjectURL(x)); return; }
            box.innerHTML = urls.map(([k, x]) => `<p><b>${NAMES[k]}</b></p><img src="${x}" alt="${NAMES[k]} of ${esc(d.name)}" style="display:block;width:100%;border-radius:14px;cursor:zoom-in" data-pic>`).join(""); b.hidden = true;
            for (const i of box.querySelectorAll("[data-pic]")) i.onclick = () => { const big = i.style.width !== "250%"; i.parentNode.style.overflowX = "auto"; i.style.width = big ? "250%" : "100%"; i.style.maxWidth = "none"; i.style.cursor = big ? "zoom-out" : "zoom-in"; };
            const y = art.querySelector("[data-first]"); if (y) { y.disabled = false; y.textContent = "Let them drive"; }
          } catch (e) { b.disabled = false; b.textContent = "Try again"; toast((e && e.say) || "The papers did not open."); }
        };
        const test = async (b, id, yes) => { b.disabled = true; try { await R.setTester(id, yes); toast("Saved"); if (here() === at) await draw(); } catch (e) { b.disabled = false; toast((e && e.say) || "That did not work. Try again."); } };
        for (const b of app.querySelectorAll("[data-untest]")) b.onclick = () => test(b, b.dataset.untest, false);
        const find = $("[data-find]"); let run = 0; if (find) find.oninput = async () => {
          const q = find.value.trim().toLowerCase(), n = ++run, box = $("[data-found]"); if (q.length < 2) { box.innerHTML = ""; return; }
          const mine = l.filter((d) => d.state === "ok" && d.name.toLowerCase().includes(q)).map((d) => ({ id: d.id, name: d.name, line: "Driver, " + d.tag })); let more = []; try { more = await C.findPeople(q); } catch { /* the drivers are still shown */ } if (n !== run || !box.isConnected) return;
          const all = [...mine, ...more.filter((p) => !mine.some((d) => d.id === p.id))].filter((p) => !tests.some((t) => t.id === p.id)).slice(0, 6);
          box.innerHTML = all.length ? ul(all.map((p) => `<li><div class="row"><span><b>${esc(p.name)}</b><small>${esc(p.line)}</small></span><button class="btn" style="min-height:58px" data-test="${esc(p.id)}">Add</button></div></li>`).join("")) : "<p>Nobody by that name. Only drivers and people who chose public are found.</p>"; for (const b of box.querySelectorAll("[data-test]")) b.onclick = () => test(b, b.dataset.test, true);
        };
        // A no and a stop take effect at once, so they are asked twice.
        const go = (b, sure, fn) => { b.onclick = async () => { if (sure && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Tap again"; return; } b.disabled = true; try { await fn(b.closest("article").querySelector("[data-note]").value.trim()); toast("Saved"); if (here() === at) await draw(); } catch (e) { b.disabled = false; toast((e && e.say) || "That did not work. Try again."); if (e && e.code === "papers_new" && here() === at) await draw(); } }; };
        for (const b of app.querySelectorAll("[data-to]")) go(b, b.dataset.to !== "ok", (n) => { const id = b.closest("[data-d]").dataset.d; return R.decide(id, b.dataset.to, n, (l.find((x) => x.id === id) || {}).papers); });
        for (const b of app.querySelectorAll("[data-close]")) go(b, false, (n) => { const id = b.closest("[data-r]").dataset.r, x = r.find((o) => String(o.id) === id); return R.closeReport(x.id, n); });
      };
      await draw();
    };
  };
})();
