/* The way in: which screens open without an account, and the age and the yes to the terms before an account is made.
   The rule (28 December 2026): accounts only from 18, useful pages open to everybody. docs/app.md says how it fits together.
   The model part has no DOM code; the screens are added by A.entryScreens (called from cloudui.js). */
(() => {
  "use strict";
  const A = (window.CampusApp = window.CampusApp || {});

  // --- Screens for guests ----------------------------------------------------------------------------------------
  // Names as in `S`. Each one works without a login and sends nothing about the guest to our server; what a guest marks or writes
  // there stays on the phone. A screen that is not in this list asks for an account, so a new screen is closed until it is added.
  A.OPEN = ["guest", "help", "safety", "about", "exams", "fees", "papers", "study", "library", "hostels", "hostels/id", "colleges", "colleges/id", "sky", "sun", "old", "campus", "tag", "share",
    "learn", "learn/id", "learn/class", "learn/read", "learn/topic", "learn/cards", "learn/card", "learn/test", "learn/paper", "learn/more", "learn/studio", "learn/edit", "learn/add"];
  // `S` holds all screens: "#learn/give" is a screen of its own and must not pass as the course called "give".
  A.guestMay = (hash, S) => { const [a, b] = String(hash).replace(/^#/, "").split("?")[0].split("/"); return A.OPEN.includes(!b ? a : S[a + "/" + b] ? a + "/" + b : a + "/id"); };

  // --- Age ----------------------------------------------------------------------------------------------------------
  // The day of birth is not asked. So in the month of the 18th birthday a person still counts as younger.
  A.isAdult = (month, year, now = new Date()) => (now.getFullYear() - year) * 12 + now.getMonth() + 1 - month > 216;
  // What was typed -> { adult } or { wrong: "month" | "year" }.
  A.readAge = (v, now = new Date()) => {
    const n = (x) => { const s = String(x == null ? "" : x).trim().replace(/[०-९]/g, (d) => "०१२३४५६७८९".indexOf(d)); return /^\d{1,4}$/.test(s) ? +s : NaN; }, m = n(v.born_month), y = n(v.born_year);
    if (!(m >= 1 && m <= 12)) return { wrong: "month" };
    if (!(y >= 1900) || y * 12 + m > now.getFullYear() * 12 + now.getMonth() + 1) return { wrong: "year" };
    return { adult: A.isAdult(m, y, now) };
  };
  // Asking everybody who already has an account, once. OFF: the owner has not decided the day on which accounts of people under 18
  // close, or what happens to accounts that never answer. It stays off without that day, also when `on` is true.
  A.AGE_ONCE = { on: false, closes: "" };   // closes: "2027-04-30"
  A.ageOnce = (o = A.AGE_ONCE) => !!o.on && /^20\d\d-\d\d-\d\d$/.test(o.closes);

  // Draft wording, for the lawyer to check. The age: campus/legal/consent-step.md.
  A.AGE_SAY = {
    en: { start: "Before you join", title: "When were you born?", tick: 'I have read the <a href="../terms.html" target="_blank" rel="noopener">terms</a> and the <a href="../privacy.html" target="_blank" rel="noopener">privacy policy</a>, and I agree.', untick: "Tick the box if you agree.",
      deal: [["We keep what you give us", "Your name, email or phone, studies, and what you write here."], ["Others see your name and posts", "Never your phone number or full email. The team's screens do not show private messages. They are opened only for a report, a fault or the law."], ["You can delete your account", "Any time, under You. Your photos and messages go with it."]], month: "Month", year: "Year", choose: "Choose", next: "Agree and go on", check: "Next", months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
      why: "You must be 18 or older to make an account. We use this only to check your age. We do not keep the month or year, only that you said you are 18 or older.",
      wrong: { month: "Choose the month.", year: "Write the year with four digits, like 1990." }, young: "Not yet", when: "You can make an account when you are 18. We have not kept anything about you.", call: "In danger, call 112. Child helpline: 1098.",
      open: "You can use exams, maps and helplines without an account.", go: "Open these pages", back: "Back", other: "हिन्दी" },
    hi: { start: "शुरू करने से पहले", title: "आपका जन्म कब हुआ?", tick: 'मैंने <a href="../terms.html" target="_blank" rel="noopener">शर्तें</a> और <a href="../privacy.html" target="_blank" rel="noopener">प्राइवेसी पॉलिसी</a> पढ़ ली हैं और मैं सहमत हूं।', untick: "सहमत हैं तो बॉक्स पर टिक करें।",
      deal: [["आप जो देते हैं, वह हम रखते हैं", "आपका नाम, ईमेल या फ़ोन, पढ़ाई और जो आप यहां लिखते हैं।"], ["दूसरे आपका नाम और पोस्ट देखते हैं", "फ़ोन नंबर और पूरा ईमेल किसी को नहीं दिखता। टीम की स्क्रीन पर निजी संदेश नहीं दिखते। उन्हें सिर्फ़ शिकायत, खराबी या कानून के लिए खोला जाता है।"], ["आप अपना खाता मिटा सकते हैं", "जब चाहें, You में जाकर। फ़ोटो और संदेश भी साथ हटते हैं।"]], month: "महीना", year: "साल", choose: "चुनें", next: "सहमत हूँ, आगे बढ़ें", check: "आगे", months: ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"],
      why: "खाता बनाने के लिए आपकी उम्र 18 साल या उससे ज़्यादा होनी चाहिए। यह सिर्फ़ उम्र जाँचने के लिए है। हम महीना या साल नहीं रखते, सिर्फ़ यह रखते हैं कि आपने अपनी उम्र 18 या उससे ज़्यादा बताई।",
      wrong: { month: "महीना चुनें।", year: "साल चार अंकों में लिखें, जैसे 1990।" }, young: "अभी नहीं", when: "आप 18 साल के होने पर खाता बना सकते हैं। हमने आपके बारे में कुछ नहीं रखा।", call: "ख़तरा हो तो 112 पर कॉल करें। चाइल्ड हेल्पलाइन: 1098।",
      open: "परीक्षा की जानकारी, नक्शा और हेल्पलाइन बिना खाते के भी देख सकते हैं।", go: "ये पेज खोलें", back: "वापस", other: "English" },
  };
  if (typeof document === "undefined") return;

  const C = A.cloud;
  A.guest = () => C.on && !C.session;
  // Where "back" leads from a main screen.
  A.front = () => (A.guest() ? "#guest" : "#home");

  A.entryScreens = ({ S, app, $, page, esc, icon, ul, toast, removeBtn, go }) => {
    const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
    const row = (h, i, c, t, s) => `<li><a class="hit" href="${h}"><span class="found t-${c}">${icon(i)}</span><span><b>${t}</b><small>${s}</small></span><span class="go" aria-hidden="true">›</span></a></li>`;
    S.guest = () => {
      if (!A.guest()) { location.replace("#home"); return; }
      page("Open to everyone", `<p>No account needed. What you choose here stays on this phone.</p>
        ${ul(row("#exams", "exam", "y", "Exam dates", "Find yours by course code") + row("#learn", "study", "g", "Study", "Outlines, guides, flashcards, tests"))}
        <h2>Help</h2>${ul(row("#help", "phone", "r", "Phone numbers", "Emergency, hospital, offices") + row("#safety", "flag", "r", "Safety", "Helplines, and what to do"))}
        <h2>University</h2>${ul(row("#fees", "fee", "o", "Fees and receipts", "Pay on the university site") + row("#papers", "dues", "c", "Certificates and forms", "Transcript, bonafide, leave") + row("#study", "exam", "p", "Registration and notices", "AMS, calendar, holidays") + row("#library", "study", "g", "Library", "Journals and theses") + row("#hostels", "house", "o", "Hostels", "Wardens and who to call") + row("#colleges", "board", "g", "Colleges", "Deans and departments"))}
        <h2>Campus</h2>${ul(row("#sky", "drop", "b", "Weather", "Pantnagar now") + row("../tuktuk/#student", "tuk", "b", "Tuk-tuk", "Rides on the campus") + row("#campus", "cube", "k", "Campus in 3D", "Fly over Pantnagar") + row("#old", "tree", "g", "Old Kumaon", "The designs in this app"))}
        <div class="card guestcard"><b>With an account</b><p>Messages, groups, discussions, the market, shops, and papers from classmates. From 18.</p><a class="btn main" href="#join">Create account</a><a class="btn wide" href="#join?login">Log in</a></div><a class="btn wide" href="#share">Share the app</a><p class="dim">Made by students, not an official university service. <a href="#about">What is real</a></p>`, "#home");
    };

    // What is kept, who sees it, how it goes, and the tick. In one language, or in both for people who are already in.
    A.deal = (lang, ticked) => { const T = A.AGE_SAY[lang || "en"], H = lang ? null : A.AGE_SAY.hi; return `<ul class="deal">${T.deal.map(([t, s], i) => `<li><b>${t}</b><span>${s}</span>${H ? `<span lang="hi">${H.deal[i][1]}</span>` : ""}</li>`).join("")}</ul><label class="yes"><input type="checkbox" name="terms" value="yes"${ticked ? " checked" : ""}><span>${T.tick}${H ? `<small lang="hi">${H.tick}</small>` : ""}</span></label>`; };
    // One frame for all screens about the age, in the look of the registration. `o`: hi (Hindi first), bars, back (a function or nothing).
    const frame = (o, T, title, body) => {
      app.innerHTML = `<div class="gate form" lang="${o.hi ? "hi" : "en"}"><div class="in"><div class="steps">${o.back ? `<button type="button" class="back" data-back aria-label="${T.back}">${BACK}</button>` : ""}${o.bars || '<span style="flex:1"></span>'}<button type="button" class="plain" data-lang lang="${o.hi ? "en" : "hi"}">${T.other}</button></div><h1 tabindex="-1">${title}</h1>${body}</div></div>`;
      if (o.back) $("[data-back]").onclick = o.back;
    };
    const swap = (o) => { o.hi = !o.hi; if (o.lang) o.lang(o.hi); };
    // The age and, for a new person, the yes to the terms on the same screen. `o` also has: only (the age alone), lang (told when the
    // language changes), lead (a line above it), after (what stands below the form), bind (for the buttons in `after`),
    // adult and young (what happens next). What was typed is read here and goes nowhere.
    A.askAge = (o, typed = {}) => {
      const T = A.AGE_SAY[o.hi ? "hi" : "en"], opt = (m, i) => `<option value="${i + 1}"${String(i + 1) === typed.born_month ? " selected" : ""}>${m}</option>`;
      frame(o, T, o.only ? T.title : T.start, `${o.lead ? `<p>${o.lead}</p>` : ""}<form novalidate autocomplete="off">${o.only ? "" : `<h2>${T.title}</h2>`}<p class="dim">${T.why}</p><div class="two"><label>${T.month}<select name="born_month"><option value="">${T.choose}</option>${T.months.map(opt).join("")}</select></label><label>${T.year}<input name="born_year" inputmode="numeric" maxlength="4" autocomplete="off" value="${esc(typed.born_year)}"></label></div>${o.only ? "" : A.deal(o.hi ? "hi" : "en", typed.terms)}<p class="err" role="alert"></p><button class="btn main">${o.only ? T.check : T.next}</button></form>${o.after || ""}`);
      const f = $("form"), now = () => Object.fromEntries(new FormData(f));
      $("[data-lang]").onclick = () => { swap(o); A.askAge(o, now()); };
      f.onsubmit = (e) => { e.preventDefault(); const x = now(), r = A.readAge(x); if (r.wrong) { $(".err").textContent = T.wrong[r.wrong]; f.elements["born_" + r.wrong].focus(); return; } if (!r.adult) { o.young(); return; } if (!o.only && !x.terms) { $(".err").textContent = T.untick; return; } o.adult($("form .main"), $(".err")); };
      if (o.bind) o.bind();
    };
    A.tooYoung = (o) => {
      const T = A.AGE_SAY[o.hi ? "hi" : "en"];
      frame(o, T, T.young, `<p>${T.when}</p><p>${T.call}</p><div class="acts"><a class="btn" href="tel:112">112</a><a class="btn" href="tel:1098">1098</a></div><p>${T.open}</p><a class="btn main" href="#guest" data-guest>${T.go}</a>`);
      $("[data-lang]").onclick = () => { swap(o); A.tooYoung(o); };
      $("[data-guest]").onclick = () => { if (o.leave) o.leave(); if (location.hash === "#guest") go(); };
    };

    // An account that was made without the question, for example with "I already have an account" and a new Google account. It is
    // empty: nobody has written a name yet, and the database lets it do nothing. Under 18 it is deleted at once.
    S.agenew =() => {
      const o = { hi: false, after: '<button type="button" class="plain" data-out>Sign out</button>', bind: () => { $("[data-out]").onclick = async () => { await C.signOut(); location.hash = "#home"; go(); }; }, adult: () => { C.sayYes(true); go(); },
        young: async () => {
          const wait = () => { app.innerHTML = '<div class="gate form"><div class="in"><h1 tabindex="-1">One moment…</h1><p class="err" role="alert"></p></div></div>'; }; wait();
          const drop = async () => { try { if (await C.dropEmpty()) A.tooYoung(o); else go(); } catch (e) { if (!$(".gate .err")) return; $(".err").textContent = C.say(e); $(".in").insertAdjacentHTML("beforeend", '<button class="btn main" data-again>Try again</button>'); $("[data-again]").onclick = () => { wait(); drop(); }; } };
          await drop();
        } };
      A.askAge(o);
    };
    // Signed in, but the account could not be loaded: without it nobody knows whether it is new.
    S.noprofile =() => { page("No connection", '<p>We could not load your account. Your login is saved.</p><button class="btn main" data-again>Try again</button><a class="btn wide" href="#help">Phone numbers</a>', ""); $("[data-again]").onclick = () => location.reload(); };

    // For people who already have an account, once. Off, see A.AGE_ONCE. "Later" lasts until the app is opened again.
    let later = false;
    A.mustAskOnce = () => A.ageOnce() && !!C.askAge && !later;
    S.ageonce =() => {
      const last = new Date(A.AGE_ONCE.closes + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }), wait = () => { later = true; go(); };
      const drop = (b) => removeBtn(b, async () => { b.disabled = true; try { await C.deleteMe(); toast("Your account is deleted."); location.hash = "#home"; go(); } catch (e) { b.disabled = false; toast(C.say(e)); } });
      const acts = (t) => `<div class="acts"><button type="button" class="btn" data-later>${t}</button><button type="button" class="btn stop" data-del>Delete</button></div>`, bind = () => { $("[data-later]").onclick = wait; drop($("[data-del]")); };
      A.askAge({ hi: false, only: true, lead: "Accounts are only for people from 18 now. / अब खाता सिर्फ़ 18 साल या उससे बड़े लोगों के लिए है।", after: `${acts("Later / बाद में")}<p class="small">Delete removes your account for good.</p>`, bind, adult: () => { C.sayYes(true); go(); },
        young: () => { page("Your account closes", `<p>Accounts are only for people from 18 now. Yours closes on <b>${last}</b>. Until then you can save what you need.</p><p lang="hi">अब खाता सिर्फ़ 18 साल या उससे बड़े लोगों के लिए है। आपका खाता <b>${last}</b> को बंद होगा। तब तक ज़रूरी चीज़ें सेव कर लें।</p>${acts("Go on / आगे")}`, ""); bind(); } });
    };
  };
})();
