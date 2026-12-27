/* Shops on campus: the menu, an order with its total and number, a call. The app sends nothing to the shop: the student calls first and then passes the order on.
   What a shop asks about later (orders, calls, what students say they bought)
   is counted in the database (supabase/migrations/20261226_shops.sql). Students' names are never shown to a shop. */
(() => {
  "use strict";
  const A = (window.CampusApp = window.CampusApp || {}), C = A.cloud;
  A.SHOP = { food: ["Food", "bowl", "o"], stationery: ["Stationery", "study", "b"], grocery: ["Grocery", "market", "g"], print: ["Print and photocopy", "dues", "k"], repair: ["Repair", "service", "t"], medical: ["Medical", "help", "r"], clothes: ["Clothes", "product", "p"], other: ["Other", "more", "c"] };
  A.PLACES = ["Chhoti Market", "Badi Market"];
  A.money = (n) => "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  // A menu as people write it, one thing on each line with its price at the end; a line that ends with ":" starts a part.
  // "Samosa 10", "Tea - Rs. 10/-", "Maggi 30/50" (half and full), "Chart paper" (price asked at the shop).
  A.readMenu = (text) => {
    const out = [], seen = new Set(); let g = "";
    const add = (n, p) => { n = A.text(n.replace(/[\s.:=\-–—|]+$/, "").replace(/^[\s.•*\-–—]+/, ""), 60); const k = g + "|" + n.toLowerCase(); if (!n || seen.has(k) || out.length >= 400) return; seen.add(k); out.push({ g, n, p }); };
    for (const raw of String(text || "").split(/\r?\n/)) {
      const line = raw.replace(/\s+/g, " ").trim(); if (!line) continue;
      if (/^[^\d₹]+:$/.test(line)) { g = A.text(line.slice(0, -1), 30); continue; }
      const m = /^(.*?[^\d\s₹.,].*?)[\s.:=\-–—|]+(?:₹|rs\.?|inr)?\s*(\d{1,5}(?:\.\d{1,2})?)(?:\s*\/\s*(\d{1,5}))?\s*(?:\/-|\/|₹|rs\.?|rupees)?-?$/i.exec(line);
      if (!m) add(line, null); else if (m[3]) { add(m[1] + ", half", +m[2]); add(m[1] + ", full", +m[3]); } else add(m[1], +m[2]);
    }
    return out;
  };
  A.writeMenu = (l) => { let g = ""; return (l || []).map((x) => { const h = x.g && x.g !== g ? x.g + ":\n" : ""; g = x.g; return h + x.n + (x.p == null ? "" : " " + x.p); }).join("\n"); };
  A.listSum = (menu, picked) => { let n = 0, sum = 0, open = false; const l = []; for (const x of menu) { const q = picked[x.n]; if (!(q > 0)) continue; n += q; if (x.p == null) open = true; else sum += q * x.p; l.push({ n: x.n, q, p: x.p }); } return { l, n, sum, open }; };
  A.findShops = (list, kind, q) => { const w = String(q || "").toLowerCase().split(/\s+/).filter(Boolean); return list.filter((s) => !kind || s.kind === kind).map((s) => { const head = `${s.name} ${s.place} ${(A.SHOP[s.kind] || [""])[0]} ${s.note}`.toLowerCase(), hits = w.length ? s.menu.filter((x) => w.every((v) => `${x.n} ${x.g}`.toLowerCase().includes(v))) : []; return !w.length || hits.length || w.every((v) => head.includes(v)) ? { s, hits } : null; }).filter(Boolean); };
  // A long food menu, put in order: similar things together under the same names in every shop, sizes of one thing on one row.
  // The first line that fits decides. [key, name, test of the thing's name, test of the shop's own heading]
  A.DISHES = [["extra", "Extras", /^extra |topping/i], ["rice", "Rice, biryani, thali", /rice|chawal|biryani|thali/i], ["snack", "Snacks and starters", /bread roll|pakora|pakoda|samos|potato|fries|chaap|kabab|triangle|manchurian|bun tikki/i, /starter/i], ["burger", "Burgers and sandwiches", /burger|sandwich|toast|pav bhaji|^bun (makkhan|cream)/i], ["roll", "Rolls", /\broll$/i], ["noodles", "Noodles and thuppa", /noodle|chowmein|thupp?a/i], ["momo", "Momo", /momo/i], ["maggi", "Maggi and pasta", /maggi|pasta/i], ["soup", "Soup", /soup/i], ["egg", "Omelettes and eggs", /omelette|(full|half) fry|^egg bhuj/i], ["roti", "Roti and paratha", /paratha|roti|naan/i], ["cold", "Shakes and cold drinks", /shake|mojito|lassi|shikanji|jal jeera|cold coffee|juice/i], ["tea", "Tea and coffee", /\btea\b|chai|coffee/i], ["chicken", "Chicken and mutton", /chicken|mutton/i], ["paneer", "Paneer", /paneer/i], ["dal", "Dal, sabzi, raita", /dal\b|daal|aloo|curry|masala|raita|mix veg|soya|chana|rajma/i, /sab[jz]i|da+l|curry/i]];
  A.DISHORDER = ["snack", "momo", "noodles", "roll", "maggi", "burger", "rice", "paneer", "chicken", "dal", "roti", "egg", "soup", "tea", "cold", "extra"];
  A.dishKind = (x) => { const w = x.n.replace(/, (quarter|half|full)$/i, ""), d = A.DISHES.find(([, , n, g]) => (g && g.test(x.g)) || n.test(w)); return d ? d[0] : ""; };
  A.dishName = (k) => (A.DISHES.find((d) => d[0] === k) || ["", k])[1];
  // "n" meat, "e" egg, "v" surely without both; "" when the name does not say it: such a thing is never called veg.
  A.dishSign = (x, kind = A.dishKind(x)) => { const n = x.n; return /non.?veg|chicken|mutton|fish|keema/i.test(n) ? "n" : /\begg|omelette|(full|half) fry/i.test(n) ? "e" : /veg|paneer|mushroom|aloo|potato|corn|chaap|soya|samos|pakoda|pakora|gobhi|mooli|pyaaz|fries|hara bhara|maggi|makkhan$/i.test(n) || /^veg\b/i.test(x.g) || ["tea", "cold", "dal", "roti", "paneer"].includes(kind) || (kind === "rice" && /plain|jeera|rajma|chole|da+l|matar/i.test(n)) || (kind === "soup" && /tomato/i.test(n)) ? "v" : ""; };
  const SIZE = /^(.*?)(?:, (quarter|half|full|\d+ ?(?:gm|kg|g|ml))| \((\d+ egg)\))$/i, cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  A.menuOf = (s) => {
    const food = s.kind === "food", m = new Map();
    s.menu.forEach((x, i) => {
      const k = food ? A.dishKind(x) || x.g || "More" : x.g || "", z = food && SIZE.exec(x.n), n = z ? z[1] : x.n, one = { i, size: z ? cap(z[2] || z[3]) : "", p: x.p }; if (!m.has(k)) m.set(k, new Map()); const g = m.get(k), old = g.get(n.toLowerCase());
      if (old && z) old.sizes.push(one); else g.set(old ? n.toLowerCase() + i : n.toLowerCase(), { n, sign: food ? A.dishSign({ ...x, n }, k) : "", sizes: [one] });
    });
    const at = (k) => { const i = A.DISHORDER.indexOf(k); return i < 0 ? 50 : i; }, low = (d) => Math.min(...d.sizes.map((z) => (z.p == null ? 1e6 : z.p))), rank = { v: 0, "": 1, e: 2, n: 3 };
    const l = [...m].map(([k, g]) => { const items = [...g.values()]; for (const d of items) if (d.sizes.length === 1 && d.sizes[0].size && /egg$/i.test(d.sizes[0].size)) { d.n += ` (${d.sizes[0].size})`; d.sizes[0].size = ""; } if (food) items.sort((a, b) => rank[a.sign] - rank[b.sign] || low(a) - low(b)); const from = Math.min(...items.map(low)); return { k, name: food ? A.dishName(k) : k, items, from: from < 1e6 ? from : null }; });
    return food ? l.sort((a, b) => at(a.k) - at(b.k)) : l;
  };
  // The same thing is written in many ways: "Kadhai Paneer", "Kadai Paneer"; "Curry Chicken", "Chicken Curry".
  const SAME = [[/kadhai/g, "kadai"], [/haandi/g, "handi"], [/kaali/g, "kali"], [/daal/g, "dal"], [/bhujiya/g, "bhujia"], [/samose/g, "samosa"], [/\bchai\b/g, "tea"], [/^plain (?=maggi$)/, ""], [/^hot (?=coffee$)/, ""]];
  A.sameDish = (n) => SAME.reduce((t, [a, b]) => t.replace(a, b), n.toLowerCase().replace(/[^a-z0-9 ]/g, "")).split(/\s+/).filter(Boolean).sort().join(" ");
  // One kind of food in all shops: first what more than one shop makes, side by side, then the rest shop by shop.
  A.dishAcross = (shops, k, sign = "") => {
    const by = new Map(), rest = [];
    for (const s of shops) { const g = s.kind === "food" && A.menuOf(s).find((x) => x.k === k); if (g) for (const d of g.items) if (!sign || d.sign === sign) { const c = A.sameDish(d.n); if (!by.has(c)) by.set(c, []); by.get(c).push({ s, d }); } }
    const both = []; for (const l of by.values()) { if (new Set(l.map((x) => x.s.id)).size > 1) both.push(l); else for (const x of l) { let r = rest.find((q) => q.s === x.s); if (!r) rest.push((r = { s: x.s, items: [] })); r.items.push(x.d); } }
    return { both: both.sort((a, b) => b.length - a.length), rest };
  };
  A.sizeText = (d) => d.sizes.map((z) => (z.p == null ? "ask" : A.money(z.p))).join(" / ");
  A.orderNo = (id) => "PC-" + String(id).replace(/[^0-9a-f]/gi, "").slice(0, 5).toUpperCase();
  A.orderText = (o, who) => [`Order ${A.orderNo(o.id)} for ${o.name}`, ...o.l.map((x) => `${x.q} x ${x.n}${x.p == null ? "" : " = " + A.money(x.q * x.p)}`), o.sum ? `Total: about ${A.money(o.sum)}${o.open ? " and more" : ""}` : "", who ? "Name: " + who : "", "Made on Pantnagar Campus"].filter(Boolean).join("\n");
  // What a shop is told: only counts, and money only when students said that they bought.
  A.shopWords = (s, r, wanted, from, to) => [`${s.name} on Pantnagar Campus`, `${from} to ${to}`, "", `${r.orders} orders made and ${r.calls} calls, from ${r.callers} students`, `${r.seen} students opened your page`, +r.listed ? `The orders were worth about ${A.money(r.listed)} on your prices` : "", r.buys ? `${r.buys} of them told us they bought, for ${A.money(r.spent)}` : "", wanted.length ? "Most asked for: " + wanted.slice(0, 5).map((w) => w.name).join(", ") : "", "", "Orders are made in the app; the student then calls you. Each one has a number that starts with PC."].filter((x, i, l) => x || (i && l[i - 1])).join("\n");
  // The poster that introduces the markets on the home screen. `until`: the last moment it is shown.
  A.MARKET_AD = { until: "2027-01-03T23:59:59+05:30" };
  A.shortShop = (n) => String(n).replace(/ (restaurant|and fast food).*$/i, "");
  // Four stalls with their shutters going up. Names come escaped; each stall shows a food that its shop sells.
  A.stallFoods = (shops) => {
    const K = { noodles: /noodle|chowmein/i, momo: /momo/i, samosa: /samos/i, tea: /\btea\b|chai|coffee/i, biryani: /biryani/i }, all = [], out = {}, used = new Set();
    for (const s of shops) for (const k in K) { const n = s.menu.filter((x) => K[k].test(x.n)).length; if (n) all.push([n, s.id, k]); }
    for (const [, id, k] of all.sort((a, b) => b[0] - a[0])) if (!out[id] && !used.has(k)) { out[id] = k; used.add(k); }
    return out;
  };
  A.marketArt = (stalls) => {
    const food = {
      noodles: '<path d="M34 104h70c0 22-14 33-35 33s-35-11-35-33z" fill="#fff6e6"/><path d="M40 103c4-15 13-13 15-5 4-14 17-14 20-1 5-11 18-9 22 6z" fill="#f2b84b"/><path d="M83 66l-12 32M93 68L79 99" stroke="#ffe0b0" stroke-width="4" stroke-linecap="round"/>',
      momo: '<ellipse cx="70" cy="128" rx="48" ry="9" fill="#fff6e6"/><path d="M25 125c0-15 10-24 20-24s20 9 20 24zM74 125c0-15 10-24 20-24s20 9 20 24z" fill="#ffe7c2"/><path d="M49 122c0-16 10-26 21-26s21 10 21 26z" fill="#fff1d9"/><path d="M70 97v11M62 100l4 9M78 100l-4 9M45 102v8M94 102v8" stroke="#c98f4e" stroke-width="2.6" stroke-linecap="round"/>',
      samosa: '<ellipse cx="70" cy="130" rx="48" ry="8" fill="#fff6e6"/><path d="M27 127l23-37 24 37z" fill="#e79a35"/><path d="M66 127l24-41 25 41z" fill="#d9822b"/><path d="M50 98l-9 17M90 95l-9 20M96 108l5 11" stroke="#a85a17" stroke-width="2.6" stroke-linecap="round"/>',
      tea: '<path d="M38 84h34l-5 51H43z" fill="#fff6e6"/><path d="M41 96h28l-3.7 36H44.7z" fill="#b5622a"/><path d="M80 98h28l-4 37H84z" fill="#fff6e6"/><path d="M83 107h22l-2.8 25H85.8z" fill="#b5622a"/><path d="M50 76c-5-7 5-9 0-17M61 76c-5-7 5-9 0-17M94 91c-5-6 5-8 0-14" fill="none" stroke="#ffe9cf" stroke-width="3" stroke-linecap="round"/>',
      biryani: '<path d="M28 118c4-22 22-32 42-32s38 10 42 32z" fill="#f3c04f"/><path d="M52 94c8-8 22-7 26 2 3 8-6 15-15 13-8-2-15-8-11-15z" fill="#a9521c"/><path d="M42 108l8 3M88 100l7 5M60 114l8-2M96 113l7 1" stroke="#fff6e6" stroke-width="3" stroke-linecap="round"/><path d="M82 90l7-6M85 92l9-2" stroke="#2f7d3f" stroke-width="3.4" stroke-linecap="round"/><path d="M22 118h96c-3 13-22 19-48 19s-45-6-48-19z" fill="#fff6e6"/>' },
      cloth = ["#ffc83d", "#14593f", "#2450c8", "#c4163a"];
    const one = ({ name, food: k }, i) => {
      const c = cloth[i % 4], x = (i % 2) * 176, y = Math.floor(i / 2) * 170, size = Math.min(19, Math.round(250 / Math.max(name.length, 1)));
      return `<g transform="translate(${x + 12} ${y + 8})"><rect y="26" width="140" height="116" rx="4" fill="#4a1409"/><rect y="26" width="140" height="116" rx="4" fill="#ffb347" opacity=".22"/>${food[k] || ""}<g class="mad-sh" style="--i:${i}"><rect y="26" width="140" height="116" fill="#8d4a33"/><path d="M0 62h140M0 78h140M0 94h140M0 110h140M0 126h140" stroke="#6d3323" stroke-width="3"/></g>
        <path d="M-8 60L2 30h136l10 30z" fill="#fff6e6"/><path d="M-8 60L2 30h17l-5 30zM36 60l3-30h20l-1 30zM80 60l-1-30h20l4 30zM126 60l-6-30h18l10 30z" fill="${c}"/>${[0, 1, 2, 3, 4, 5, 6].map((k) => `<path d="M${-8 + k * 22.3} 59.5h22.3c0 15-22.3 15-22.3 0z" fill="${k % 2 ? "#fff6e6" : c}"/>`).join("")}
        <rect x="4" width="132" height="29" rx="5" fill="#fff6e6"/><text x="70" y="21" text-anchor="middle" font-size="${size}" font-weight="720" fill="#4a1409">${name}</text><rect x="-8" y="140" width="156" height="10" rx="3" fill="#e9b07a"/></g>`;
    };
    const l = stalls.slice(0, 4);
    return `<svg class="mad-art" viewBox="0 0 340 ${l.length > 2 ? 334 : 164}" role="img" aria-label="Shops: ${l.map((x) => x.name).join(", ")}">${l.map(one).join("")}</svg>`;
  };
  if (typeof document === "undefined") return;

  const get = (k, d) => { try { return JSON.parse(localStorage.getItem("pantnagar-app:v1:" + k)) || d; } catch { return d; } }, put = (k, v) => { try { localStorage.setItem("pantnagar-app:v1:" + k, JSON.stringify(v)); } catch { /* kept until the app closes */ } };
  // Calls work without internet, so what could not be counted now is counted later.
  const flush = async () => { const l = get("shop-wait", []); if (!l.length) return; put("shop-wait", []); for (const x of l) try { await C.shopTap(x.id, x.shop, x.how, x.items); } catch (e) { if (e.offline) put("shop-wait", [...get("shop-wait", []), x].slice(-30)); } };
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
  const count = (shop, how, items = [], id = newId()) => { const x = { id, shop, how, items }; C.shopTap(x.id, shop, how, items).then(flush).catch((e) => { if (e.offline && how !== "open") put("shop-wait", [...get("shop-wait", []), x].slice(-30)); }); };

  A.shopScreens = ({ S, app, $, page, esc, ul, icon, toast, onForm, share, openMap }) => {
    const live = () => C.on && C.session && C.profile && C.profile.ready, here = () => location.hash, may = () => live() && C.profile.admin;
    const failed = (box, e, again) => { if (!box) return; box.innerHTML = `<p class="err" role="alert">${esc(e.status === 404 ? "Shops open soon." : C.say(e))}</p><button class="btn" data-again>Try again</button>`; box.querySelector("[data-again]").onclick = again; };
    const tone = (k) => A.SHOP[k] || A.SHOP.other, pic = (s) => (s.photo ? `<img class="want-pic" src="${esc(C.shopPic(s.photo))}" alt="" loading="lazy">` : `<span class="found t-${tone(s.kind)[2]}">${icon(tone(s.kind)[1])}</span>`);
    let all = get("shops", []), at0 = 0;
    const load = async (fresh) => { if (!fresh && all.length && Date.now() - at0 < 6e4) return all; try { all = await C.shops(); at0 = Date.now(); put("shops", all); } catch (e) { if (!all.length || !e.offline) throw e; } return all; };
    const telOf = (s) => "tel:" + (s.phone.length === 10 ? "+91" + s.phone : s.phone), called = (s) => { if (!s.live) return; count(s.id, "call"); if (!get("shop-ask", null)) put("shop-ask", { shop: s.id, name: s.name, sum: 0, at: Date.now() }); };
    const dayOf = (t) => new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

    const SIGN = { v: ["Veg", "Without meat and egg"], e: ["Egg", "With egg"], n: ["Non-veg", "With meat"] }, dot = (k) => (SIGN[k] ? `<i class="sign ${k}" role="img" aria-label="${SIGN[k][0]}"></i>` : ""), signs = (has) => { const l = ["v", "e", "n"].filter(has); return l.length > 1 ? `<div class="pills" role="group" aria-label="Show"><button type="button" data-sign="" aria-pressed="true">All</button>${l.map((k) => `<button type="button" data-sign="${k}" aria-pressed="false">${dot(k)}${SIGN[k][0]}</button>`).join("")}</div>` : ""; };
    let jump = null;   // which group to open when a shop is reached from a kind of food

    S.shops = async () => {
      if (!live()) { location.replace("#market"); return; }
      const at = here(), st = S.shops.st || (S.shops.st = { kind: "", q: "" });
      page("Shops", `${A.marketTabs("shops")}<label class="seekbar">${A.glyph("seek")}<input type="search" data-q placeholder="Samosa, notebook, a shop" aria-label="Search all shops" autocomplete="off" value="${esc(st.q)}"></label><div data-kinds></div><div data-list aria-live="polite"><p class="dim">Loading…</p></div><div data-foods></div>${may() ? '<div class="acts"><a class="btn" href="#shopedit/new">Add a shop</a><a class="btn" href="#shopnums">Numbers</a></div>' : ""}`); A.bindMarketTabs();
      let l; try { l = await load(); } catch (e) { if (here() === at) failed($("[data-list]"), e, S.shops); return; } if (here() !== at) return;
      const draw = () => {
        const foods = st.q ? [] : A.DISHORDER.filter((k) => k !== "extra").map((k) => { const g = l.filter((x) => x.live && x.kind === "food").map((x) => A.menuOf(x).find((y) => y.k === k)).filter(Boolean); return { k, n: g.length, from: Math.min(...g.map((y) => y.from ?? 1e6)) }; }).filter((x) => x.n);
        $("[data-foods]").innerHTML = foods.length ? `<h2>What do you want to eat?</h2><div class="foods">${foods.map((x) => `<a href="#dish/${x.k}"><b>${esc(A.dishName(x.k))}</b><small>${x.n} ${x.n === 1 ? "shop" : "shops"}${x.from < 1e6 ? ", from " + A.money(x.from) : ""}</small></a>`).join("")}</div>` : "";
        const kinds = [...new Set(l.map((s) => s.kind))]; if (!kinds.includes(st.kind)) st.kind = "";
        $("[data-kinds]").innerHTML = kinds.length > 1 ? `<div class="pills" role="group" aria-label="Show">${[["", "All"], ...kinds.map((k) => [k, tone(k)[0]])].map(([k, t]) => `<button type="button" data-kind="${k}" aria-pressed="${st.kind === k}">${t}</button>`).join("")}</div>` : "";
        for (const b of app.querySelectorAll("[data-kind]")) b.onclick = () => { st.kind = b.dataset.kind; draw(); };
        const hit = A.findShops(l, st.kind, st.q), places = [...new Set(hit.map((h) => h.s.place))].sort((a, b) => (A.PLACES.indexOf(b) - A.PLACES.indexOf(a)) || a.localeCompare(b));
        $("[data-list]").innerHTML = hit.length ? places.map((p) => `<h2>${esc(p || "On campus")}</h2>${ul(hit.filter((h) => h.s.place === p).map(({ s, hits }) => `<li><a class="hit" href="#shop/${s.id}">${pic(s)}<span class="mid"><b>${esc(s.name)}</b><small class="one">${hits.length ? hits.slice(0, 3).map((x) => esc(x.n) + (x.p == null ? "" : " " + A.money(x.p))).join(", ") : [tone(s.kind)[0], s.hours].filter(Boolean).map(esc).join(", ")}</small></span>${s.live ? '<span class="go" aria-hidden="true">›</span>' : '<span class="tag">Not shown yet</span>'}</a></li>`).join(""))}`).join("") + (hit.some((h) => h.s.lat) ? '<button class="btn wide" data-map>See them on the map</button>' : "")
          : l.length ? "<p>No shop has that yet.</p>" : '<div class="empty"><b>Shops are coming</b><p>We are visiting the markets one by one. Soon you see what each shop sells, make your order and call from here.</p></div>';
        const m = $("[data-map]"); if (m) m.onclick = () => openMap({ choose: false, pins: hit.filter((h) => h.s.lat).map(({ s }) => ({ place: { lat: s.lat, lng: s.lng }, name: s.name, go: "#shop/" + s.id })) });
      };
      $("[data-q]").oninput = (e) => { st.q = e.target.value; draw(); }; draw();
    };

    // One kind of food in every shop, to compare.
    S["dish/id"] = async (k) => {
      if (!live()) { location.replace("#market"); return; } if (!A.DISHORDER.includes(k)) { location.replace("#shops"); return; }
      const at = here(); page(A.dishName(k), '<div data-box><p class="dim">Loading…</p></div>', "#shops"); let l; try { l = (await load()).filter((s) => s.live); } catch (e) { if (here() === at) failed($("[data-box]"), e, () => S["dish/id"](k)); return; } if (here() !== at) return;
      const seen = l.filter((s) => s.kind === "food").flatMap((s) => (A.menuOf(s).find((g) => g.k === k) || { items: [] }).items); let sign = "";
      const go = (s, inner) => `<button type="button" data-shop="${s.id}">${inner}</button>`, short = (s) => esc(A.shortShop(s.name));
      $("[data-box]").innerHTML = `${signs((x) => seen.some((d) => d.sign === x))}<div data-list class="dishes"></div><p class="dim">Two prices: half and full. Tap a shop to order there.</p>`;
      const draw = () => {
        const { both, rest } = A.dishAcross(l, k, sign);
        $("[data-list]").innerHTML = `${both.length ? `<h2>Compare</h2><ul class="cmp">${both.map((x) => `<li><span class="mid">${dot(x[0].d.sign)}<b>${esc(x[0].d.n)}</b></span>${x.map(({ s, d }) => go(s, `<span>${short(s)}</span><b>${A.sizeText(d)}</b>`)).join("")}</li>`).join("")}</ul>` : ""}${rest.length ? `<h2>${both.length ? "Only in one shop" : "In the shops"}</h2>${rest.map((r) => `<details${rest.length === 1 ? " open" : ""}><summary><span><b>${esc(r.s.name)}</b><small>${r.items.length} ${r.items.length === 1 ? "thing" : "things"}</small></span><i aria-hidden="true"></i></summary><ul class="cmp">${r.items.map((d) => `<li>${go(r.s, `<span>${dot(d.sign)}${esc(d.n)}</span><b>${A.sizeText(d)}</b>`)}</li>`).join("")}</ul></details>`).join("")}` : ""}` || "<p>Nothing like that here.</p>";
      };
      $("[data-list]").onclick = (e) => { const b = e.target.closest("[data-shop]"); if (b) { jump = { id: +b.dataset.shop, k }; location.hash = "#shop/" + b.dataset.shop; } };
      for (const b of app.querySelectorAll("[data-sign]")) b.onclick = () => { sign = b.dataset.sign; for (const o of app.querySelectorAll("[data-sign]")) o.setAttribute("aria-pressed", o === b); draw(); }; draw();
    };

    S["shop/id"] = async (id) => {
      if (!live()) { location.replace("#market"); return; }
      const at = here(); page("Shop", '<div data-box><p class="dim">Loading…</p></div>', "#shops");
      let s; try { s = (await load()).find((x) => x.id === +id) || (await load(true)).find((x) => x.id === +id); } catch (e) { if (here() === at) failed($("[data-box]"), e, () => S["shop/id"](id)); return; }
      if (here() !== at) return; if (!s) { page("Shop", "<p>This shop is not here any more.</p>", "#shops"); return; }
      if (s.live) count(s.id, "open");
      const key = "shop-list-" + s.id, picked = get(key, {}), groups = A.menuOf(s), all1 = groups.flatMap((g) => g.items), small = all1.length <= 14, want = jump && jump.id === s.id ? jump.k : ""; jump = null; let sign = "";
      const has = (k) => all1.some((d) => d.sign === k), dishRow = (d) => `<li class="dish" data-d="${d.sizes[0].i}"><span class="mid">${dot(d.sign)}<b>${esc(d.n)}</b></span><span class="sizes">${d.sizes.map((z) => { const x = s.menu[z.i], q = picked[x.n] || 0; return `<button type="button" data-add="${z.i}" class="${q ? "on" : ""}" aria-label="Add ${esc(x.n)}, ${z.p == null ? "ask the price" : A.money(z.p)}">${z.size ? `<small>${esc(z.size)}</small>` : ""}<b>${z.p == null ? "Ask" : A.money(z.p)}</b></button>`; }).join("")}</span>${d.sizes.filter((z) => picked[s.menu[z.i].n]).map((z) => { const x = s.menu[z.i]; return `<span class="took"><span>${esc(z.size || "In your order")}</span><span class="qty"><button type="button" data-less="${z.i}" aria-label="One less ${esc(x.n)}">−</button><b>${picked[x.n]}</b><button type="button" data-more="${z.i}" aria-label="One more ${esc(x.n)}">+</button></span></span>`; }).join("")}</li>`;
      page(s.name, `<p class="shophead">${[tone(s.kind)[0], s.place, s.hours].filter(Boolean).map(esc).join(", ")}</p>${s.live ? "" : '<div class="note"><b>Not shown yet.</b> Only the team sees this page.</div>'}${s.photo ? `<img class="shoppic" src="${esc(C.shopPic(s.photo))}" alt="${esc(s.name)}">` : ""}${s.note ? `<p>${esc(s.note)}</p>` : ""}
        <div class="pills">${s.lat ? '<button type="button" data-map>Map</button><a href="../#shop=' + s.id + '">3D</a>' : ""}<button type="button" data-share>Share</button>${may() ? `<a href="#shopedit/${s.id}">Change</a><a href="#shopnums/${s.id}">Numbers</a>` : ""}</div>
        ${s.menu.length > 12 && !small ? `<label class="seekbar">${A.glyph("seek")}<input type="search" data-q placeholder="Search this shop" aria-label="Search this shop" autocomplete="off"></label>` : ""}${signs(has)}<div data-menu class="dishes"></div>${s.menu.length ? `<p class="dim">Prices written down on ${dayOf(s.updated_at)}. The shop may have changed them.</p>` : '<p>Its menu is not written down yet. Call and ask.</p>'}<div class="buybar" data-bar></div>`, "#shops");
      const q = $("[data-q]"), menu = () => {
        const w = q ? q.value.trim().toLowerCase().split(/\s+/).filter(Boolean) : [], l = groups.map((g) => ({ ...g, items: g.items.filter((d) => (!sign || d.sign === sign) && w.every((v) => `${d.n} ${g.name}`.toLowerCase().includes(v))) })).filter((g) => g.items.length);
        $("[data-menu]").innerHTML = l.map((g) => { const body = `<ul>${g.items.map(dishRow).join("")}</ul>`, mine = g.items.reduce((n, d) => n + d.sizes.reduce((m, z) => m + (picked[s.menu[z.i].n] || 0), 0), 0); return small || !g.name ? body : `<details data-g="${esc(g.k)}"${w.length || l.length === 1 || g.k === want ? " open" : ""}><summary><span><b>${esc(g.name)}</b><small>${g.items.length} ${g.items.length === 1 ? "thing" : "things"}${g.from == null ? "" : ", from " + A.money(g.from)}</small></span><em data-mine>${mine || ""}</em><i aria-hidden="true"></i></summary>${body}</details>`; }).join("") || (s.menu.length ? "<p>Not on the menu.</p>" : "");
        // One group open at a time, and its name stays in sight.
        for (const d of app.querySelectorAll("[data-menu] summary")) d.onclick = () => { const me = d.parentElement; if (me.open) return; const t = d.getBoundingClientRect().top; for (const o of app.querySelectorAll("[data-menu] details[open]")) if (o !== me) o.open = false; scrollBy(0, d.getBoundingClientRect().top - t); };
      };
      const bar = () => { const r = A.listSum(s.menu, picked), last = get("shop-order-" + s.id, null); $("[data-bar]").innerHTML = r.n ? `<button class="btn main" data-make>Make the order${r.sum ? ", " + A.money(r.sum) : ""}<small>${r.n} ${r.n === 1 ? "thing" : "things"}</small></button>` : last ? `<a class="btn main" href="#shoporder/${s.id}">See your order</a>` : s.phone ? '<button class="btn main" data-ring>Call the shop</button>' : ""; const m = $("[data-make]"), c = $("[data-ring]"); if (m) m.onclick = make; if (c) c.onclick = () => { called(s); location.href = telOf(s); }; };
      const make = () => {
        const r = A.listSum(s.menu, picked), old = get("shop-order-" + s.id, null), o = { id: old && !old.called && Date.now() - old.at < 36e5 ? old.id : newId(), shop: s.id, name: s.name, l: r.l, sum: r.sum, open: r.open, at: Date.now() };
        put("shop-order-" + s.id, o); if (s.live) { count(s.id, "order", r.l.map(({ n, q: k }) => ({ n, q: k })), o.id); put("shop-ask", { shop: s.id, name: s.name, sum: r.sum, at: Date.now() }); }
        for (const k of Object.keys(picked)) delete picked[k]; put(key, picked); location.hash = "#shoporder/" + s.id;
      };
      $("[data-menu]").onclick = (e) => {
        const b = e.target.closest("button"), li = e.target.closest("[data-d]"); if (!b || !li) return; const i = +(b.dataset.add ?? b.dataset.more ?? b.dataset.less), x = s.menu[i], n = Math.max(0, Math.min(99, (picked[x.n] || 0) + (b.dataset.less == null ? 1 : -1))); if (n) picked[x.n] = n; else delete picked[x.n]; put(key, picked);
        const d = all1.find((y) => y.sizes[0].i === +li.dataset.d), box = li.closest("details"); li.outerHTML = dishRow(d); const f = $(`[data-d="${li.dataset.d}"] ${b.dataset.less != null && n ? `[data-less="${i}"]` : b.dataset.more != null ? `[data-more="${i}"]` : `[data-add="${i}"]`}`); if (f) f.focus({ preventScroll: true });
        if (box) { const g = groups.find((y) => y.k === box.dataset.g), t = g.items.reduce((m, y) => m + y.sizes.reduce((o, z) => o + (picked[s.menu[z.i].n] || 0), 0), 0); box.querySelector("[data-mine]").textContent = t || ""; } bar();
      };
      for (const b of app.querySelectorAll("[data-sign]")) b.onclick = () => { sign = b.dataset.sign; for (const o of app.querySelectorAll("[data-sign]")) o.setAttribute("aria-pressed", o === b); menu(); };
      if (q) q.oninput = menu; menu(); bar(); if (want) { const o = $(`[data-g="${want}"]`); if (o) setTimeout(() => o.scrollIntoView({ block: "start" }), 60); }
      const m = $("[data-map]"); if (m) m.onclick = () => openMap({ choose: false, pins: [{ place: { lat: s.lat, lng: s.lng }, name: s.name }] });
      $("[data-share]").onclick = () => share(s.name, `${s.name}, ${s.place || "Pantnagar"}: menu and prices on Pantnagar Campus ${location.href.split("#")[0]}#shop/${s.id}`);
    };

    // The order, as the student made it. Nothing has gone to the shop yet, and the screen says so.
    S["shoporder/id"] = async (id) => {
      if (!live()) { location.replace("#market"); return; }
      const at = here(), o = get("shop-order-" + id, null); if (!o) { location.replace("#shop/" + id); return; }
      let s; try { s = (await load()).find((x) => x.id === +id); } catch { /* shown without the number */ } if (here() !== at) return; s = s || { id: +id, phone: "", whatsapp: false };
      const say = (n) => (n.length === 10 ? n.slice(0, 5) + " " + n.slice(5) : n);
      page("Your order", `<p class="shophead">${esc(o.name)}, ${A.orderNo(o.id)}</p><div class="pane"><ul class="slist all">${o.l.map((x) => `<li><b>${x.q} ×</b><span>${esc(x.n)}</span><em>${x.p == null ? "ask" : A.money(x.p * x.q)}</em></li>`).join("")}</ul><p class="stotal"><span>Total, about</span><b>${A.money(o.sum)}${o.open ? " and more" : ""}</b></p></div>
        <div class="note"><b>The shop does not have this yet.</b> Call first, then send it.</div>
        ${s.phone ? `<h2>1. Call the shop</h2><a class="btn main wide" data-call href="${telOf(s)}">Call ${say(s.phone)}</a><p class="dim">Ask if it is there, the final price, and if you pick it up.</p><h2>2. Send the order</h2><button class="btn wide" data-copy>Copy the order</button>${s.whatsapp ? '<button class="btn wide" data-num>Copy the number</button><p class="dim">Paste the order in WhatsApp to this number, or read it out on the call.</p>' : '<p class="dim">Read it out on the call, or show it at the counter.</p>'}` : '<p>This shop gave no number. Show this at the counter.</p><button class="btn wide" data-copy>Copy the order</button>'}
        <button class="btn wide" data-change>Change the order</button>`, "#shop/" + id);
      const copy = async (b, text, done) => { try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement("textarea"); t.value = text; t.style.cssText = "position:fixed;opacity:0"; document.body.append(t); t.select(); const ok = document.execCommand("copy"); t.remove(); if (!ok) { A.sheet(`<h2>Copy this</h2><textarea rows="8" readonly>${esc(text)}</textarea>`); return; } } const was = b.textContent; b.textContent = done; setTimeout(() => { if (b.isConnected) b.textContent = was; }, 2500); };
      const c = $("[data-call]"), n = $("[data-num]"); if (c) c.onclick = () => { called(s); put("shop-order-" + id, { ...o, called: 1 }); }; if (n) n.onclick = () => copy(n, s.phone, "Number copied");
      $("[data-copy]").onclick = (e) => { copy(e.currentTarget, A.orderText(o, C.profile.name || ""), "Copied. Now paste it"); A.moment("order"); };
      $("[data-change]").onclick = () => { put("shop-list-" + id, Object.fromEntries(o.l.map((x) => [x.n, x.q]))); location.hash = "#shop/" + id; };
    };

    // Asked once, when the student is back in the app after the call.
    A.askBought = () => {
      const a = get("shop-ask", null); if (!a || !live() || document.hidden || document.querySelector("dialog[open]")) return; const age = Date.now() - a.at; if (age < 45e3 || (a.later && Date.now() < a.later)) return; if (age > 6 * 864e5) { put("shop-ask", null); return; }
      const d = A.sheet(`<h2>Did you buy from ${esc(a.name)}?</h2><p>It helps the shop see that students come from here. These numbers carry no names.</p><form><label>How much, about? <small>(₹)</small><input name="n" inputmode="numeric" maxlength="6" autocomplete="off" value="${a.sum ? Math.round(a.sum) : ""}"></label><p class="err" role="alert"></p><button class="btn main wide">Yes, I bought</button></form><button class="btn wide" data-no>No</button><button class="btn wide" data-later>Not yet</button>`);
      const say = async (n) => { put("shop-ask", null); d.close(); try { await C.shopBought(a.shop, n); if (n) toast("Thank you"); } catch (e) { if (e.offline) put("shop-ask", { ...a, later: Date.now() + 36e5 }); } };
      d.querySelector("form").onsubmit = (e) => { e.preventDefault(); const n = +String(e.target.n.value).replace(/[₹,\s]/g, ""); if (!(n > 0 && n <= 50000)) { d.querySelector(".err").textContent = "Write the amount in rupees."; return; } say(n); };
      d.querySelector("[data-no]").onclick = () => say(0); d.querySelector("[data-later]").onclick = () => { put("shop-ask", { ...a, later: Date.now() + 864e5 / 2 }); d.close(); };
      put("shop-ask", { ...a, later: Date.now() + 864e5 / 2 });
    };
    document.addEventListener("visibilitychange", () => { if (!document.hidden && live()) { setTimeout(A.askBought, 700); flush(); } });

    // The market's own poster: each time the app is opened, until the day in A.MARKET_AD, and only if there is an open shop to go to.
    let shown = false;
    A.marketAd = async () => {
      if (shown || !live() || Date.now() > Date.parse(A.MARKET_AD.until) || document.querySelector("dialog[open]")) return; shown = true;
      let l; try { l = (await load()).filter((s) => s.live); } catch { return; }
      if (!l.length || document.querySelector("dialog[open]") || (location.hash && location.hash !== "#home")) return;
      const foods = A.stallFoods(l.slice(0, 4)), d = document.createElement("dialog"); d.className = "mad"; d.setAttribute("aria-labelledby", "mad-h");
      d.innerHTML = `<div class="mad-in"><h2 id="mad-h" tabindex="-1" autofocus>Introducing Markets</h2><p>Look at the shops, make your order here, then call them.</p>${A.marketArt(l.map((s) => ({ name: esc(A.shortShop(s.name)), food: foods[s.id] })))}<p class="mad-more">More is on the way. We are already building it.</p></div><div class="mad-end"><a class="btn main" href="#shops">See the shops</a><button class="btn">Not now</button></div>`;
      d.onclick = (e) => { if (e.target === d || e.target.closest("a, button")) d.close(); }; d.onclose = () => d.remove(); document.body.append(d); d.showModal();
    };

    // --- The team ---------------------------------------------------------------------------------------------------
    const edit = async (id) => {
      if (!may()) { location.replace("#shops"); return; }
      const at = here(); page(id ? "Change the shop" : "Add a shop", '<div data-box><p class="dim">Loading…</p></div>', id ? "#shop/" + id : "#shops");
      let s = { name: "", kind: "food", place: "", phone: "", whatsapp: false, hours: "", note: "", photo: "", menu: [], agreed: false, live: false, lat: null, lng: null };
      if (id) { try { s = (await load(true)).find((x) => x.id === +id); } catch (e) { if (here() === at) failed($("[data-box]"), e, () => edit(id)); return; } if (!s) { location.replace("#shops"); return; } } if (here() !== at) return;
      const st = { place: s.lat ? { lat: s.lat, lng: s.lng, name: "Marked on the map" } : null, blob: null };
      page(id ? "Change the shop" : "Add a shop", `<form><label>Name on the board<input name="name" maxlength="60" required autocomplete="off" value="${esc(s.name)}"></label>
        <fieldset class="picks"><legend>What kind?</legend>${Object.entries(A.SHOP).map(([k, [t]]) => `<label><input type="radio" name="kind" value="${k}"${k === s.kind ? " checked" : ""}><span>${t}</span></label>`).join("")}</fieldset>
        <label>Which market?<input name="place" list="shop-places" maxlength="60" autocomplete="off" value="${esc(s.place)}" placeholder="Chhoti Market"></label><datalist id="shop-places">${A.PLACES.map((p) => `<option value="${p}">`).join("")}</datalist>
        <p class="lab">Where it stands</p><button type="button" class="btn wide" data-where>${st.place ? "Marked. Change it" : "Mark it on the map"}</button><p class="warn1">Stand in front of the shop and tap "Where I am". Move the pin if it is on the wrong shop.</p>
        <label>Phone<input name="phone" type="tel" maxlength="16" autocomplete="off" value="${esc(s.phone)}"></label><label class="latt"><input type="checkbox" name="whatsapp"${s.whatsapp ? " checked" : ""}><span>This number has WhatsApp</span></label>
        <label>Open <small>(if you know)</small><input name="hours" maxlength="60" autocomplete="off" value="${esc(s.hours)}" placeholder="8 am to 9 pm, closed on Tuesday"></label>
        <label>Menu or things it sells<textarea name="menu" rows="10" placeholder="Snacks:&#10;Samosa 10&#10;Maggi 30/50&#10;Drinks:&#10;Tea 10">${esc(A.writeMenu(s.menu))}</textarea></label><p class="warn1" data-read></p>
        <label>One line about it <small>(if you want)</small><input name="note" maxlength="160" autocomplete="off" value="${esc(s.note)}"></label>
        <p class="lab">Photo of the shop</p><label class="drop"><span data-prev>${s.photo ? `<img src="${esc(C.shopPic(s.photo))}" alt=""><em>Change it</em>` : `${A.UI.camera}<b>Front of the shop</b><small>No people in the photo</small>`}</span><input type="file" accept="image/*" data-photo aria-label="Photo of the shop"></label>
        <label class="latt"><input type="checkbox" name="agreed"${s.agreed ? " checked" : ""}><span>The owner said yes to showing the name, number and prices</span></label><label class="latt"><input type="checkbox" name="live"${s.live ? " checked" : ""}><span>Show it to everybody</span></label>
        <p class="err" role="alert"></p><button class="btn main">Save</button></form>${id ? '<button class="btn stop wide" data-del>Remove the shop</button>' : ""}`, id ? "#shop/" + id : "#shops");
      const f = $("form"), read = () => { const l = A.readMenu(f.menu.value), no = l.filter((x) => x.p == null).length; $("[data-read]").textContent = l.length ? `${l.length} things${no ? `, ${no} without a price` : ""}. Last one: ${l[l.length - 1].n}${l[l.length - 1].p == null ? "" : ", " + A.money(l[l.length - 1].p)}` : "One thing on each line, the price at the end."; }; f.menu.oninput = read; read();
      $("[data-where]").onclick = async (e) => { const b = e.currentTarget, p = await openMap({ at: st.place }); if (p) { st.place = p; b.textContent = "Marked. Change it"; } };
      $("[data-photo]").onchange = async (e) => { const x = e.target.files[0]; if (!x) return; try { st.blob = await C.small(x); $("[data-prev]").innerHTML = `<img src="${URL.createObjectURL(st.blob)}" alt=""><em>Take it again</em>`; } catch { toast("That picture could not be read."); } };
      onForm((v) => {
        const phone = String(v.phone || "").replace(/\D/g, "").replace(/^(?:91|0)(?=[6-9]\d{9}$)/, ""); if (phone && !/^(0\d{10}|[6-9]\d{9})$/.test(phone)) return "Check the phone number."; if (v.live && !v.agreed) return "Ask the owner first, then tick both boxes."; if (v.live && !st.place) return "Mark it on the map first.";
        const b = $("form .main"); b.disabled = true; b.textContent = "Saving…";
        C.shopSave(id ? +id : null, { name: v.name, kind: v.kind, place: v.place, lat: st.place ? st.place.lat : null, lng: st.place ? st.place.lng : null, phone, whatsapp: !!v.whatsapp, hours: v.hours, note: v.note, photo: s.photo, menu: A.readMenu(v.menu), agreed: !!v.agreed, live: !!v.live }, st.blob).then((r) => { at0 = 0; all = []; toast("Saved"); location.hash = "#shop/" + r; }).catch((x) => { b.disabled = false; b.textContent = "Save"; $(".err").textContent = C.say(x); }); return "";
      });
      const del = $("[data-del]"); if (del) del.onclick = async () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = "Tap again. Its numbers go too"; return; } del.disabled = true; try { await C.shopDrop(+id); at0 = 0; all = []; location.hash = "#shops"; } catch (e) { del.disabled = false; toast(C.say(e)); } };
    };
    S["shopedit/new"] = () => edit(""); S["shopedit/id"] = (id) => edit(id);

    const SPAN = [[7, "7 days"], [14, "14 days"], [30, "30 days"], [90, "3 months"]];
    const numbers = async (id) => {
      if (!may()) { location.replace("#home"); return; }
      const at = here(), st = numbers.st || (numbers.st = { days: 14 }), back = id ? "#shopnums" : "#dashboard"; page("Shop numbers", '<div data-box><p class="dim">Loading…</p></div>', back);
      let l, days, want; try { [l, days, want] = await Promise.all([C.shopNumbers(st.days), C.shopDays(id ? +id : null, Math.min(st.days, 90)), C.shopWanted(id ? +id : null, st.days)]); } catch (e) { if (here() === at) failed($("[data-box]"), e, () => numbers(id)); return; } if (here() !== at) return;
      const one = id ? l.find((x) => x.id === +id) : null; if (id && !one) { location.replace("#shopnums"); return; }
      const sum = (k) => l.reduce((n, x) => n + Number(x[k]), 0), r = one || { seen: sum("seen"), orders: sum("orders"), calls: sum("calls"), callers: sum("callers"), listed: sum("listed"), buys: sum("buys"), spent: sum("spent") }, top = Math.max(1, ...days.map((d) => +d.orders)), short = (d) => new Date(String(d).slice(0, 10) + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
      page(one ? one.name : "Shop numbers", `<div class="pills" role="group" aria-label="How long">${SPAN.map(([n, t]) => `<button type="button" data-days="${n}" aria-pressed="${n === st.days}">${t}</button>`).join("")}</div>
        <div class="nums">${[[r.orders, "orders made"], [A.money(r.listed), "worth of orders"], [r.calls, "calls"], [one ? r.callers : r.seen, one ? "students ordered or called" : "shop pages opened"], [one ? r.seen : l.filter((x) => x.live).length, one ? "students opened the page" : "shops shown"], [A.money(r.spent), `${r.buys} said they bought`]].map(([n, t]) => `<div><b>${n}</b><small>${t}</small></div>`).join("")}</div>
        <h2>Orders, day by day</h2><div class="days" role="img" aria-label="${esc(days.map((d) => short(d.d) + ": " + d.orders).join(", "))}">${days.map((d) => `<span><em>${days.length <= 14 && +d.orders ? d.orders : ""}</em><i style="height:${Math.round((d.orders / top) * 90)}px"></i></span>`).join("")}</div><div class="ends"><span>${short(days[0].d)}</span><span>Today</span></div>
        ${want.length ? `<h2>Most asked for</h2>${ul(want.map((w) => `<li><div class="row"><span class="mid">${esc(w.name)}</span><b>${Number(w.times)}</b></div></li>`).join(""))}` : ""}
        ${one ? '<button class="btn main wide" data-share>Send this to the shop</button>' : `<h2>Each shop</h2>${l.length ? ul(l.map((x) => `<li><a class="hit" href="#shopnums/${x.id}"><span class="found t-${tone(x.kind)[2]}">${icon(tone(x.kind)[1])}</span><span class="mid"><b>${esc(x.name)}</b><small>${x.orders} orders, ${x.calls} calls, ${x.seen} opened it</small></span><span class="go" aria-hidden="true">›</span></a></li>`).join("")) : '<p>No shop yet.</p><a class="btn main" href="#shopedit/new">Add a shop</a>'}`}
        <p class="dim">An order is made in the app; the student then calls the shop, so not every order is a sale. A call is a tap on Call. Bought is what students told us, never a guess. Taps by the team are left out. Shops see only these counts, no names.</p>`, back);
      for (const b of app.querySelectorAll("[data-days]")) b.onclick = () => { st.days = +b.dataset.days; numbers(id); };
      const s = $("[data-share]"); if (s) s.onclick = () => share(one.name, A.shopWords(one, r, want, dayOf(Date.now() - (st.days - 1) * 864e5), dayOf(Date.now())));
    };
    S.shopnums = () => numbers(""); S["shopnums/id"] = (id) => numbers(id);
  };
})();
