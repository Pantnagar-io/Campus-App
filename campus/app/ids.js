/* The student ID, once: a photo of the card, read on the phone, then woman or man, and hostel. The phone only sorts out what is no student card;
   a person accepts or rejects. Who that is, and which hostel group opens, is decided in the database (supabase/migrations), not here. */
(() => {
  "use strict";
  const A = (window.CampusApp = window.CampusApp || {}), C = A.cloud;
  // THE CARD. Everything that depends on how the university prints it is here and nowhere else. We have not seen its format from the university
  // yet: when the samples come, change these lines and the tests that begin with "the card". Never put a picture of a card into this
  // repository, only words and rules. The database has its own check of the number: student_ids_num_check.
  A.CARD = {
    digits: [4, 7],                      // the shortest and the longest number we accept
    fromBarcode: (text) => (/^\d+$/.test(text) ? A.studentNo(text) : ""),   // the barcode holds the number and nothing else
    tells: () => ({}),                   // what a number tells by itself, for example (num) => ({ joined: 2025, sex: "f", hostel: "sarojini" }). Nothing yet.
    // The layout: words printed on every card, and words of the university's name. A card needs so many of each; a covered or dark corner may hide the rest.
    labels: ["father", "programme", "blood", "admission", "permanent", "address", "telephone", "signature", "registrar"], needLabels: 3,
    university: ["pantnagar", "ballabh", "university", "agriculture", "technology"], needUniversity: 2,
    course: /\b(?:programme|program|course|degree)\b[\s:.\-]*(.+)/i,       // the line with the course
    year: /\badmission\b\D{0,12}(20\d\d)\b/i,                              // the line with the year of admission
    // How a course is printed, and what it is called in this app. The first one that fits counts.
    courses: [[/\bb\W{0,2}tech/i, "B.Tech"], [/\bm\W{0,2}tech/i, "M.Tech"], [/\bb\W{0,2}v\W{0,2}sc/i, "B.V.Sc. & A.H."], [/\bm\W{0,2}v\W{0,2}sc/i, "M.V.Sc."], [/\bb\W{0,2}f\W{0,2}sc/i, "B.F.Sc."], [/\bm\W{0,2}f\W{0,2}sc/i, "M.F.Sc."], [/\bb\W{0,2}sc\b.*horti/i, "B.Sc. Horticulture"], [/\bb\W{0,2}sc\b.*(?:community|home)/i, "B.Sc. Community Science"], [/\bb\W{0,2}sc\b.*agri/i, "B.Sc. Agriculture"], [/\bm\W{0,2}sc\b/i, "M.Sc."], [/\bm\W{0,2}b\W{0,2}a\b/i, "MBA"], [/\bm\W{0,2}c\W{0,2}a\b/i, "MCA"], [/\bph\W{0,2}d\b/i, "Ph.D."], [/\bdiploma\b/i, "Diploma"]],
    // texts: what the reader saw, one text for each try. me: { name, department, joined } from the account. Only what is sure is given back:
    // a year counts when it was read twice, or once and it is the one we expect.
    read(texts, me = {}) {
      const all = texts.join("\n"), words = all.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2), has = (a) => words.some((b) => near(a, b)), some = (l) => l.filter(has).length;
      const name = String(me.name || "").toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !/^(kumari?|singh|sri|devi)$/.test(w)).map(has);   // the first name, or two others: a father or a stranger may share the family name
      const line = texts.flatMap((t) => t.split("\n").map((l) => (A.CARD.course.exec(l) || [])[1]).filter(Boolean)), found = line.map((l) => [l, (A.CARD.courses.find(([r]) => r.test(l)) || [])[1]]).find((x) => x[1]);
      const own = String(me.department || "").toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3 && w !== "engineering"), printed = found ? found[0].toLowerCase().split(/[^a-z]+/) : [];
      const years = texts.map((t) => +(A.CARD.year.exec(t) || [])[1]).filter((y) => y >= 2015 && y <= new Date().getFullYear()), joined = years.find((y) => y === me.joined || years.filter((z) => z === y).length > 1) || null;
      const labels = some(A.CARD.labels); return { ok: labels >= A.CARD.needLabels && some(A.CARD.university) >= A.CARD.needUniversity, labels, words: new Set(words.filter((x) => x.length > 3 && /[aeiou]/.test(x))).size,
        name: !!name[0] || name.filter(Boolean).length > 1, degree: found ? found[1] : "", branch: own.length > 0 && own.every((a) => printed.some((b) => near(a, b))) ? me.department : "", joined };
    },
  };
  // The same word, with one letter read wrong when it is long enough.
  const near = (a, b) => { if (a === b) return true; if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, d = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (a.length >= b.length) i++; if (b.length >= a.length) j++; } return d + (a.length - i) + (b.length - j) <= 1; };
  // Why a photo is not taken: one plain reason, and whether a better photo of the same thing could help.
  A.CARD_NO = { blank: ["There is no card in this photo.", false], blur: ["The photo is not sharp enough.", true], nobar: ["No student card with a barcode was found.", true], number: ["This is not a student card.", false], other: ["This is not a student card of this university.", false], unclear: ["The print on the card could not be read.", true] };
  // The year a student joined, from the year of study. A new session starts in July. People with lateral entry start in the 2nd year.
  A.sessionOf = (now = new Date()) => now.getFullYear() - (now.getMonth() < 6 ? 1 : 0);
  A.joinedIn = (year, lateral = false, now = new Date()) => { const n = parseInt(year, 10); return n >= 1 && n <= 5 ? A.sessionOf(now) - n + 1 + (lateral && n > 1 ? 1 : 0) : null; };
  A.batches = (now = new Date()) => { const s = A.sessionOf(now); return [s, s - 1, s - 2, s - 3, s - 4]; };
  A.studentNo = (s) => { const t = String(s || "").replace(/@.*$/, "").replace(/\D/g, ""); return t.length >= A.CARD.digits[0] && t.length <= A.CARD.digits[1] ? t : ""; };

  // Who usually lives where, as told by students on 26 December 2026. Only a suggestion: the student chooses.
  const UG = /^(B\.|Diploma)/, isUG = (p) => UG.test(p.degree || "") || p.degree === "Other";
  A.hostelGuess = (p, sex, lateral = false) => {
    const n = parseInt(p.year, 10) || 0, d = p.degree || "", bio = /biotech/i.test(p.department || ""), food = /food/i.test(p.department || ""), col = p.college || "", tech = /^Technology/.test(col), vet = /^Veterinary/.test(col), agri = /^Agriculture/.test(col), com = /^Community/.test(col), fish = /^Fisheries/.test(col);
    if (sex === "m") {
      if (d === "Diploma") return ["pant"]; if (d === "Ph.D.") return ["shivalik", "shastri"]; if (d === "MBA") return n === 1 ? ["chitranjan-2"] : n === 2 ? ["shastri"] : []; if (/^M\.(Sc|V|F)/.test(d)) return ["shivalik"];
      if (!isUG(p)) return []; if (lateral) return ["tagore"];
      if (bio) return { 1: ["nehru"], 2: ["tagore"], 3: ["shivalik"], 4: ["tagore"] }[n] || [];
      if (food) return { 2: ["chitranjan-2"], 3: ["chitranjan-2"], 4: ["chitranjan-1"] }[n] || [];
      if (tech) return { 1: ["bipin-rawat"], 2: ["patel"], 3: ["silver-jubilee"], 4: ["vishvesharya", "shivalik"] }[n] || [];
      if (vet) return n === 1 ? ["nehru"] : n > 1 ? ["pant"] : []; if (agri) return n === 1 ? ["nehru"] : n > 1 ? ["chitranjan-1"] : [];
      if (com) return n === 2 || n === 3 ? ["shivalik"] : n === 4 ? ["chitranjan-1", "chitranjan-2"] : []; return [];
    }
    if (sex === "f") {
      const man = ["mandakini-1", "mandakini-2", "mandakini-3"];
      if (d === "MBA") return ["ambedkar"]; if (d === "M.Tech") return [...man, "golden-jubilee"]; if (d && !isUG(p)) return ["golden-jubilee"];
      if (tech && !food) return n === 1 ? ["saraswati"] : n > 1 ? [...man, "saraswati"] : []; if (bio) return n === 1 ? ["saraswati"] : n === 2 ? ["saraswati", ...man] : n > 2 ? man : [];
      if (n === 1) return ["sarojini", "gandhi", "subhash"]; if (food) return n > 1 ? ["subhash"] : []; if (com) return n > 1 ? ["kasturba"] : []; if (vet) return n > 1 ? ["kasturba", "gangotri"] : [];
      if (fish) return n === 2 || n === 3 ? ["subhash"] : n === 4 ? ["kasturba"] : []; return [];
    }
    return [];
  };

  // For the person who decides: what is unusual about a request. Older rows and older databases do not say what was read.
  // Goes with a request whose number was typed because the card could not be read.
  A.TYPED = "Typed by the student, not read";
  A.idOdd = (x) => {
    if (x.card_says && x.card_says.course === A.TYPED) return ["The card could not be read. See the card yourself before you accept.", ...(x.twin ? ["Somebody else gave the same number"] : [])];
    const c = x.card_says && Object.keys(x.card_says).length ? x.card_says : null, l = []; if (x.twin) l.push("Somebody else gave the same number"); if (!c && !x.card && !x.card_read) l.push(x.card_says ? "No card was read" : "What was read is not known yet");
    if (c && !c.name) l.push("Name not found on the card"); if (c && c.course && !String(x.line).startsWith(c.course.split(",")[0])) l.push("The card says another course"); if (c && !c.year) l.push("The year was chosen, not read from the card"); else if (c && x.joined && c.year !== x.joined) l.push("The card says another year"); return l;
  };
  A.idOrder = (list) => list.map((x) => [A.idOdd(x).length, x]).sort((a, b) => b[0] - a[0] || Date.parse(a[1].created_at) - Date.parse(b[1].created_at)).map((r) => r[1]);
  // One tap rejects. The student reads the second text.
  A.ID_NO = [["Wrong name", "The name on the card is not yours."], ["Wrong number", "This number belongs to somebody else."], ["Not this hostel", "You do not live in this hostel."]];

  A.idScreens = ({ S, app, $, page, esc, ul, icon, toast, onForm }) => {
    const live = () => C.on && C.session && C.profile && C.profile.ready, here = () => location.hash, student = () => live() && C.profile.role === "student" && C.profile.listed;
    const failed = (box, e, again) => { if (!box) return; box.innerHTML = `<p class="err" role="alert">${esc(C.say(e))}</p><button class="btn" data-again>Try again</button>`; box.querySelector("[data-again]").onclick = again; };
    const radio = (name, title, list, on, cls = "") => `<fieldset class="picks ${cls}"><legend>${title}</legend>${list.map(([v, t]) => `<label><input type="radio" name="${name}" value="${esc(v)}"${String(v) === String(on) ? " checked" : ""}><span>${esc(t)}</span></label>`).join("")}</fieldset>`;
    A.idState = async () => { if (!student()) return null; return (await C.idMine())[0] || { state: "none" }; };
    // Every student gives the ID once before using the app (the gate in cloudui.js). Not asked: drivers, teachers, staff, alumni, and the team.
    const must = () => C.needsId && C.mustId();

    const NONE = "none";   // lives in no hostel
    S.id = async () => {
      if (!student()) { location.replace(live() ? "#me" : "#home"); return; }
      const at = here(), p = C.profile; page("Student ID", '<div data-box><p class="dim">Loading…</p></div>', must() ? "" : "#groups");
      let was, open; try { [was, open] = await Promise.all([C.idMine(), C.openGroups()]); was = was[0] || null; } catch (e) { if (here() === at) failed($("[data-box]"), e, S.id); return; }
      if (here() !== at) return;
      const halls = open.filter((g) => g.kind === "hostel").sort((a, b) => a.name.localeCompare(b.name)), st = { read: null, num: was && was.state !== "no" ? was.num : "", hostel: was ? was.hostel || (was.state !== "no" ? NONE : "") : "", look: 0 }, years = A.batches(), first = was ? was.joined : A.joinedIn(p.year), saved = !!st.num;
      const note = !was ? (must() ? "<p><b>One step before you begin.</b> Every student shows their ID once. It puts you into the groups of your batch and keeps strangers out. You can go on as soon as it is sent.</p>" : "<p>Once, for your hostel group. It keeps women's hostels to women, men's hostels to men, and strangers out of both.</p>") : `<div class="note">${{ waiting: `<b>Waiting for approval.</b> ${was.hostel_name ? `${esc(was.hostel_name)} opens after a yes.` : "You can use the app meanwhile."}`, ok: `<b>Approved ✓</b> ${was.hostel_name ? esc(was.hostel_name) + ". " : ""}You can change your hostel here.`, no: `<b>Please send it again.</b> ${esc(was.why || "The card did not match.")}` }[was.state]}</div>`;
      page("Student ID", `${note}<form class="idf"><p class="lab">${saved ? "Your ID card" : "First, a photo of your ID card"}</p>
        <label class="drop idcard"><span data-prev>${A.UI.camera}<b>${saved ? "Only needed if your details changed" : "Take a photo of your card"}</b><small>The barcode, your name, course and year must be sharp.<br>You may cover your birthday, address and phone number.</small></span><input type="file" accept="image/*" data-photo aria-label="Photo of your ID card"></label>
        <p class="warn1">Read by itself on your phone. The photo is not sent to us, and no person sees it.</p><div data-card aria-live="polite"></div>
        <div data-rest hidden><div data-batch>${radio("joined", "Which batch? <small>The year you joined</small>", years.map((y) => [y, y]), first, "five")}</div><label class="latt"><input type="checkbox" name="lateral"${was && was.lateral_entry ? " checked" : ""}><span>I came by lateral entry</span></label>${radio("sex", "I am a", [["f", "Woman"], ["m", "Man"]], was ? was.sex : "", "two2")}<div data-halls></div><p class="err" role="alert"></p><button class="btn main">${saved ? "Save" : "Send for approval"}</button></div></form>
        <p class="dim">${A.UI.lock.replace("<svg", '<svg class="lk"')}We keep your number and what you choose here, to keep strangers out. Until somebody has decided, also what the phone read: course, year, and whether your name was there. <b>You can delete your number yourself, here, at any time.</b> Once accepted, your year, hostel and whether you are a woman or a man stay until you delete your account. Your number is never shown to other students. This is not an official university check.</p>${must() ? '<p class="dim"><a href="#me">My account: sign out or delete</a> · <a href="#help">Emergency numbers</a> · <a href="../privacy.html">Privacy policy</a></p>' : ""}`, must() ? "" : "#groups");
      // The details belong to the student: gone with two taps, any time.
      if (was) {
        const el = document.createElement("div"); el.className = "cardgone"; el.innerHTML = was.num ? `<span><b>${was.state === "ok" ? "Your ID number" : "Your ID details"}</b><small>${was.state === "ok" ? "Your hostel group stays open without them." : "If you delete them, your request is taken back."}</small></span><button type="button" class="btn stop" data-gone>Delete</button>` : "<span><b>Your ID number is deleted ✓</b><small>Your hostel group stays open.</small></span>"; $("form.idf").before(el);
        const b = el.querySelector("[data-gone]"); if (b) b.onclick = async () => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Tap again"; setTimeout(() => { if (b.isConnected && !b.disabled) { delete b.dataset.sure; b.textContent = "Delete"; } }, 3500); return; } b.disabled = true; try { const kept = (await C.idForget()) === "ok"; C.idGiven(kept); toast(kept ? "Your ID number is deleted" : "Your ID details are deleted"); if (here() === at) S.id(); } catch (e) { b.disabled = false; toast(C.say(e)); } };
      }
      const f = $("form"), about = () => ({ ...p, degree: (st.read && st.read.degree) || p.degree });
      const draw = () => {
        const sex = f.elements.sex.value, box = $("[data-halls]"); if (!sex) { box.innerHTML = ""; return; }
        const l = halls.filter((h) => !h.sex || h.sex === sex), hint = A.hostelGuess(about(), sex, f.elements.lateral.checked).map((k) => l.find((h) => h.key === "hostel:" + k)).filter(Boolean), rest = l.filter((h) => !hint.includes(h)), lone = hint.length === 1;
        if (st.hostel !== NONE && !l.some((h) => h.id === st.hostel)) st.hostel = lone ? hint[0].id : "";
        box.innerHTML = `<fieldset class="picks halls"><legend>Which hostel do you live in now?</legend>${hint.map((h) => `<label><input type="radio" name="hall" value="${h.id}"${h.id === st.hostel ? " checked" : ""}><span>${esc(h.name)}</span></label>`).join("")}</fieldset>${lone ? '<p class="dim">Most of your year lives here. Change it if you do not.</p>' : ""}<label class="oth"><select aria-label="${hint.length ? "Another hostel" : "Your hostel"}" data-other><option value="">${hint.length ? "Another hostel" : "Choose your hostel"}</option><option value="${NONE}"${st.hostel === NONE ? " selected" : ""}>I do not live in a hostel</option>${rest.map((h) => `<option value="${h.id}"${h.id === st.hostel ? " selected" : ""}>${esc(h.name)}</option>`).join("")}</select></label>`;
        const sel = $("[data-other]"); for (const r of box.querySelectorAll("[name=hall]")) r.onchange = () => { st.hostel = r.value; sel.value = ""; };
        sel.onchange = () => { st.hostel = sel.value; for (const r of box.querySelectorAll("[name=hall]")) r.checked = false; };
      };
      for (const r of f.querySelectorAll("[name=sex], [name=lateral]")) r.onchange = draw; draw();

      // The card: what was read, or one reason why the photo is not taken. A number is never typed.
      const box = $("[data-card]"), rest = () => { $("[data-rest]").hidden = !st.num; $("[data-batch]").hidden = !!(st.read && st.read.joined); }, says = (rows) => `<dl class="says">${rows.filter((r) => r[1]).map(([t, v]) => `<dt>${t}</dt><dd>${v}</dd>`).join("")}</dl>`;
      const refuse = (title, tips, button, go) => {
        st.read = null; st.num = ""; rest(); box.innerHTML = `<div class="note" role="alert"><b>${title}</b>${tips ? '<ul class="fits tips"><li>Come close, so that the card fills the picture.</li><li>Lay it flat in good light, without a shine on the barcode.</li><li>Hold still until the picture is sharp.</li></ul>' : ""}</div><button type="button" class="btn main wide" data-again>${button}</button><button type="button" class="btn wide" data-hand>My card cannot be read</button>`;
        box.querySelector("[data-again]").onclick = go; box.querySelector("[data-hand]").onclick = byHand;
      };
      // A card that no phone can read: the number is typed, and the request says so. The person who decides has to see the card with their own eyes.
      const byHand = () => {
        st.read = null; st.num = ""; st.typed = true; rest(); $("[data-rest] .btn.main").textContent = "Send for approval";
        box.innerHTML = '<div class="note"><b>Type the number from your card.</b> Somebody from the team or your hostel then asks to see the card. Your group opens after that.</div><label>Number under the barcode, or your ID number<input data-num inputmode="numeric" maxlength="7" autocomplete="off" placeholder="4 to 7 digits"></label><button type="button" class="btn wide" data-again>Try the photo again</button>';
        const i = box.querySelector("[data-num]"); i.oninput = () => { const v = i.value.replace(/\D/g, ""); st.num = /^\d{4,7}$/.test(v) ? v : ""; rest(); }; i.focus();
        box.querySelector("[data-again]").onclick = () => { st.typed = false; $("[data-photo]").click(); };
      };
      const took = (r) => {
        st.typed = false;
        st.read = r; st.num = r.num; const t = A.CARD.tells(r.num), set = (n, v) => { const i = v && f.querySelector(`[name=${n}][value="${v}"]`); if (i) i.checked = true; }, h = t.hostel && halls.find((x) => x.key === "hostel:" + t.hostel);
        if (!r.joined) set("joined", t.joined); set("sex", t.sex); if (h) st.hostel = h.id; $("[data-rest] .btn.main").textContent = "Send for approval";
        box.innerHTML = `<div class="idno"><p class="tag g">Read from your card</p><b>${esc(r.num)}</b>${says([["Name", r.name ? esc(p.name) : '<span class="tag s">not found</span>'], ["Course", esc([r.degree, r.branch].filter(Boolean).join(", "))], ["Year of admission", r.joined]])}</div>${r.name ? "" : '<p class="warn1">Is your name in the app the same as on the card? <a href="#me/edit">Change it</a>, or take the photo again. You can also send it like this.</p>'}`;
        draw(); rest();
      };
      const readIt = async (file) => {
        const me = ++st.look, mine = () => here() === at && me === st.look; st.read = null; st.num = ""; rest(); box.innerHTML = '<p class="warn1" role="status">Reading your card…</p><div class="readbar"><i></i></div>';
        let r; try { r = await A.readStudentCard(file, { name: p.name, department: p.department, joined: A.joinedIn(p.year) }, (n) => { const i = mine() && box.querySelector(".readbar i"); if (i) i.style.width = Math.round(6 + n * 94) + "%"; }); } catch { if (mine()) refuse("The reader could not start. Check your internet.", false, "Try again", () => readIt(file)); return; }
        if (!mine()) return; if (r.no) refuse(...A.CARD_NO[r.no], "Take another photo", () => $("[data-photo]").click()); else took(r);
      };
      if (saved) box.innerHTML = `<div class="idno"><small>Your number</small><b>${esc(st.num)}</b></div>`; rest();
      $("[data-photo]").onchange = (e) => {
        const x = e.target.files[0]; e.target.value = ""; if (!x) return; const i = new Image(); i.alt = "Your card"; i.src = URL.createObjectURL(x); i.onerror = () => toast("That picture could not be read.");
        i.onload = () => { if (here() !== at) return; $("[data-prev]").replaceChildren(i, Object.assign(document.createElement("em"), { textContent: "Take it again" })); $(".drop").classList.add("has"); $(".err").textContent = ""; readIt(x); };
      };
      onForm((v, wrong) => {
        if (!st.num) return ""; const c = st.read, joined = (c && c.joined) || +v.joined; if (!joined) return "Choose your batch."; if (!v.sex) return "Choose woman or man."; if (!st.hostel) return "Choose your hostel.";
        if (!c && !st.typed && (was.joined !== joined || was.sex !== v.sex)) return "Take a photo of your card, because your details changed.";
        // seen is always false: the phone never says yes. A database that does not know `card_says` yet gets the request without it.
        const b = $("[data-rest] .btn.main"), ask = { num: st.num, joined, sex: v.sex, lateral_entry: !!v.lateral, hostel: st.hostel === NONE ? null : st.hostel, seen: false }, card = c ? { name: c.name, course: [c.degree, c.branch].filter(Boolean).join(", "), year: c.joined } : st.typed ? { course: A.TYPED } : {}; b.disabled = true; b.textContent = "Sending…";
        C.idClaim({ ...ask, card_says: card }).catch((e) => { if (e.status === 404) return C.idClaim(ask); throw e; }).then(async (r) => { const first = must(); C.idGiven(); await C.fresh().catch(() => {}); toast(r === "ok" ? "Your hostel group is open" : c ? "Your card was read. Waiting for approval." : "Sent. Waiting for approval."); const to = first ? "#home" : r === "ok" && st.hostel !== NONE ? "#groups/" + st.hostel : "#groups"; if (here() === to || (first && !here())) A.again(); else location.hash = to; }).catch((e) => { b.disabled = false; b.textContent = "Try again"; wrong(C.say(e)); });
        return "";
      });
    };

    // Once a day until it is done, never on top of another window.
    A.askId = async () => {
      const K = "pantnagar-id", day = new Date().toDateString(); if (!student() || document.querySelector("dialog[open]")) return;
      try { if (localStorage.getItem(K) === day) return; } catch { return; }
      let m; try { m = await A.idState(); } catch { return; } if (!m || !["none", "no"].includes(m.state) || A.gate() || document.querySelector("dialog[open]") || (location.hash && location.hash !== "#home")) return;
      try { localStorage.setItem(K, day); } catch { /* asked again next time */ }
      const d = document.createElement("dialog"); d.className = "sheet"; d.setAttribute("aria-labelledby", "sheet-h");
      d.innerHTML = `<span class="found big2 t-o">${icon("house")}</span><h2 id="sheet-h" tabindex="-1" autofocus>${m.state === "no" ? "Your ID needs another look" : "Which hostel are you in?"}</h2><p>${m.state === "no" ? esc(m.why || "Please send it again.") : "Add your student ID once, and your hostel group opens. Women's groups have only women, men's groups only men."}</p><a class="btn main wide" href="#id">Add my student ID</a><button class="btn wide">Later</button>`;
      d.onclick = (e) => { if (e.target === d || e.target.closest("a, button")) d.close(); }; d.onclose = () => d.remove(); document.body.append(d); d.showModal();
    };

    // --- For the people who run the app ---------------------------------------------------------------------------
    S.ids = async () => {
      if (!live()) { location.replace("#home"); return; }
      const at = here(), back = C.profile.admin ? "#dashboard" : "#groups"; page("Student IDs", '<p>Accept only who lives there. The phone read these cards; it cannot know whose hand held them.</p><div data-box><p class="dim">Loading…</p></div><div data-ok></div><div data-sum></div>', back);
      const undo = async () => {
        const box = $("[data-ok]"); let g; try { g = await C.idAccepted(); } catch { return; } if (here() !== at || !box) return;
        box.innerHTML = g.length ? `<details><summary class="btn">Accepted in the last 14 days (${g.length})</summary><p class="dim">Was one of them wrong? Taking it back closes the groups, and the student has to send the ID again.</p>${ul(g.map((x, i) => `<li><div class="row"><span><b>${esc(x.name)}</b><small>${esc([x.line, x.hostel_name || "no hostel"].filter(Boolean).join(", "))}</small></span><button type="button" class="btn sm stop" data-back="${i}">Take back</button></div></li>`).join(""))}</details>` : "";
        for (const b of box.querySelectorAll("[data-back]")) b.onclick = async () => {
          const x = g[+b.dataset.back]; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Tap again"; setTimeout(() => { if (b.isConnected && !b.disabled) { delete b.dataset.sure; b.textContent = "Take back"; } }, 3500); return; }
          b.disabled = true; try { await C.idDecide(x.person, false, "It was accepted by mistake. Please send your ID again.", ""); toast(`${x.name.split(" ")[0]}: taken back`); b.closest("li").remove(); } catch (e) { b.disabled = false; b.textContent = "Take back"; toast(C.say(e)); }
        };
      };
      undo();
      let l, c; try { [l, c] = await Promise.all([C.idList(), C.idCounts(), A.teamMe()]).then((r) => { if (!r[2]) location.replace("#home"); return r; }); } catch (e) { if (here() === at) failed($("[data-box]"), e, S.ids); return; } if (here() !== at) return;
      const by = new Map(); for (const r of c) { const k = r.joined; if (!by.has(k)) by.set(k, { f: [], m: [] }); by.get(k)[r.sex].push(r); }
      const sum = (x) => x.reduce((n, r) => n + Number(r.n), 0), names = (x) => x.map((r) => `${esc(r.hostel_name || "No hostel")} ${r.n}`).join(", ") || "Nobody yet";
      $("[data-sum]").innerHTML = by.size ? `<h2>By batch</h2>${[...by].map(([y, g]) => `<div class="pane"><h3>${y}</h3><p><b>Women, ${sum(g.f)}:</b> ${names(g.f)}</p><p><b>Men, ${sum(g.m)}:</b> ${names(g.m)}</p></div>`).join("")}` : "";
      l = A.idOrder(l); const count = () => { const n = app.querySelectorAll(".idc").length; $("[data-n]").textContent = `${n} waiting`; if (!n) S.ids(); }, says = (x, k) => (x.card_says && x.card_says[k]) || "";
      $("[data-box]").innerHTML = l.length ? `<h2 data-n>${l.length} waiting</h2>${l.map((x, i) => `<article class="pane idc" data-i="${i}">${A.idOdd(x).map((t) => `<p class="tag s">${t}</p>`).join("") || `<p class="tag g">${x.card ? "With a photo" : "Read from the card, nothing unusual"}</p>`}${x.card ? '<button type="button" class="btn wide" data-see>Show the card</button>' : ""}<h3>${esc(x.name)}</h3><p>${esc(x.line)}</p>
        <dl class="says">${[["Number", `<b>${esc(x.num)}</b>`], ["On the card", esc(says(x, "course"))], [says(x, "year") ? "Admission" : "Batch", `${x.joined}${x.lateral_entry ? ", lateral entry" : ""}${says(x, "year") || !x.card_says ? "" : ", chosen"}`], ["Hostel", `${esc(x.hostel_name || "Lives in no hostel")}, ${x.sex === "f" ? "woman" : "man"}`]].filter((r) => r[1]).map(([t, v]) => `<dt>${t}</dt><dd>${v}</dd>`).join("")}</dl>
        <button class="btn main wide" data-yes>Accept</button><p class="lab">Reject</p><div class="acts">${A.ID_NO.map(([t], n) => `<button class="btn sm stop" data-w="${n}">${t}</button>`).join("")}</div></article>`).join("")}` : "<p>Nothing is waiting.</p>";
      for (const a of app.querySelectorAll(".idc")) {
        const x = l[+a.dataset.i], end = async (yes, why = "") => { for (const b of a.querySelectorAll("button")) b.disabled = true; try { await C.idDecide(x.person, yes, why, x.card); toast(`${x.name.split(" ")[0]}: ${yes ? "accepted" : "rejected"}`); a.remove(); if (here() === at) { count(); undo(); } A.teamMe(true).catch(() => {}); } catch (e) { for (const b of a.querySelectorAll("button")) b.disabled = false; toast(C.say(e)); } };
        if (x.card) a.querySelector("[data-see]").onclick = async (e) => { const b = e.currentTarget; b.disabled = true; try { const u = URL.createObjectURL(await C.cardFile(x.card)); b.outerHTML = `<img src="${u}" alt="Card of ${esc(x.name)}">`; } catch (y) { b.disabled = false; toast(C.say(y)); } };
        a.querySelector("[data-yes]").onclick = () => end(true); for (const w of a.querySelectorAll("[data-w]")) w.onclick = () => end(false, A.ID_NO[+w.dataset.w][1]);
      }
    };
  };
})();
