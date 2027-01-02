/* Share the app: ready messages and posters, inside the app. Nothing is sent from here by itself: a person taps Share and picks
   where it goes. The posters are drawn on the phone, so they need no picture files and work without internet. */
(() => {
  "use strict";
  const A = (window.CampusApp = window.CampusApp || {});

  // The address to share (README, "Two addresses"). With "app/", so that a link with a screen after the # opens the app and not the 3D map.
  A.SHARE_URL = "https://pantnagar-io.github.io/Campus-App/app/";

  // [key, for whom, screen the link opens, Hinglish, English]
  A.MESSAGES = [
    ["app", "Anybody", "", "Exam dates, tuk-tuk, fees, campus market aur bahut kuch, Pantnagar ke liye ek app mein. Free hai, students ne banayi hai.", "Exam dates, tuk-tuks, fees, a campus market and more, in one app for Pantnagar. Free, made by students."],
    ["exam", "Exam time", "#exams", "Exam chal rahe hain? Pantnagar Campus app mein apna course code daalo aur exam date dekho. Date dekhne ke liye account nahi chahiye. Students ki banayi free app hai, university ki official app nahi.", "Exams on? Type your course code in Pantnagar Campus to see your exam date. No account needed for that. Free, made by students, not an official university app."],
    ["semester", "New semester", "#join/student", "Naya semester, sab ek jagah: apne hostel aur class ka group, warden aur emergency numbers, fees aur registration ke links. Account 18 saal se. Students ki banayi app, university ki official service nahi.", "New semester, one place: your hostel and class groups, warden and emergency numbers, links for fees and registration. Accounts from 18. Made by students, not an official university service."],
    ["market", "Buy and sell", "#join", "Kuch bechna hai, koi skill offer karni hai, ya kuch banwana hai? Pantnagar Campus ke Market mein likho. Deal se pehle saamne milo aur saaman dekh lo. Account 18 saal se.", "Something to sell, a skill to offer, or something you want made? Post it in the Market on Pantnagar Campus. Meet in person and check the item before you pay. Accounts from 18."],
    ["cr", "Class representative", "#join/student", "Hi, hum kuch students ne Pantnagar Campus app banayi hai (official university app nahi). Isme exam dates, study tools aur class group hai. Aapko theek lage to apni class mein share kar dijiye. Jo kami dikhe, app ke Feedback mein likhiye. Koi pressure nahi.", "Hi, a few of us students built the Pantnagar Campus app (it is not an official university app). It has exam dates, study tools and class groups. If you find it useful, please share it with your class. Tell us what is missing through Feedback in the app. No pressure at all."],
    ["alumni", "Alumni", "#join/alumni", "Respected Sir/Ma'am, hum Pantnagar ke students ek app bana rahe hain jo students, teachers aur alumni ko jodti hai. Degree aur saal chunkar aap apna batch aur department dhoondh sakte hain. Yeh student project hai, university ki official service nahi. Aap judein aur batayein ki aapko kya theek lagta hai, to humein khushi hogi.", "Respected Sir/Ma'am, we are students at Pantnagar building an app that brings students, teachers and alumni together. Choose your degree and year to find your batch and department. It is a student project, not an official university service. We would be grateful if you joined and told us what you think."],
    ["teacher", "Teachers", "#join/teacher", "Respected Sir/Ma'am, hum Pantnagar ke kuch students ek app bana rahe hain jo students, teachers aur alumni ko ek jagah laati hai: exam dates, hostel aur office numbers, aur class aur department ke groups. Yeh student project hai, university ki official service nahi. Thoda waqt mile to dekhiye aur batayein ki aapke kaam ka kya hoga.", "Respected Sir/Ma'am, a few of us students at Pantnagar are building one app that brings students, teachers and alumni together: exam dates, hostel and office numbers, and groups for each class and department. It is a student project, not an official university service. If you have a few minutes, please have a look and tell us what would be useful to you."],
    ["staff", "Staff", "#join/staff", "Respected Sir/Ma'am, hum Pantnagar ke kuch students ne ek app banayi hai: hostel aur office ke phone numbers, fees aur forms ke links, campus shops ke menu aur groups. Yeh student project hai, university ki official service nahi. Dekhiye, aur koi number ya link galat lage to app ke Feedback mein batayein.", "Respected Sir/Ma'am, a few of us students at Pantnagar have built an app with hostel and office phone numbers, links for fees and forms, menus of campus shops, and groups. It is a student project, not an official university service. Please have a look, and if a number or a link is wrong, tell us through Feedback in the app."],
  ];
  // The app knows no fare today. When payment inside the app goes live, the two texts below and the tuk-tuk poster change with it.
  A.RIDE_MESSAGES = [
    ["ride", "Tuk-tuk: students", "../tuktuk/#student", "Ab Pantnagar Campus app mein tuk-tuk maango. Driver haan kare to map pe aata dekho, baithte waqt start code batao, kiraya driver se tay karke cash do. Account chahiye, sirf 18+. Students ki banayi app hai, university ki official service nahi.", "Ask for a tuk-tuk in Pantnagar Campus. When a driver accepts, watch it come on the map, tell the start code as you get in, and pay the driver in cash, at the fare you agree. Needs an account, 18 and over. Made by students, not an official university service."],
    // For drivers there is one text, in Hindi.
    ["driver", "Tuk-tuk: drivers", "#driver", "भैया, Pantnagar Campus ऐप में टुक-टुक बुकिंग है। चलाने के लिए चाहिए: इंटरनेट और लोकेशन वाला स्मार्टफ़ोन, और ड्राइविंग लाइसेंस, रजिस्ट्रेशन (RC) और बीमा की साफ़ फ़ोटो। नीचे के लिंक से ड्राइवर का खाता बनाइए (उम्र 18+), फिर अपना नाम, टुक-टुक नंबर और तीनों कागज़ भेजिए। टीम की मंज़ूरी के बाद ड्यूटी चालू कर सकेंगे। ड्यूटी के समय ऐप का पेज स्क्रीन पर खुला रहे। किराया आप और सवारी तय करेंगे, पैसा नकद। यह छात्रों की बनाई ऐप है, विश्वविद्यालय की आधिकारिक सेवा नहीं।", ""],
  ];
  A.messages = (lang, rides = false) => [...(rides ? A.RIDE_MESSAGES : []), ...A.MESSAGES].map(([key, who, at, hi, en]) => ({ key, who, text: `${(lang === "en" && en) || hi}\n${new URL(at, A.SHARE_URL).href}` }));

  const WORDS = {
    hi: { foot: ["Students ki banayi app.", "University ki official service nahi."] },
    en: { foot: ["Made by students.", "Not an official university app."] },
  };
  // head: one line each, the last one in yellow. steps: [what to do, a few words more].
  A.POSTERS = [
    { key: "exam", who: "Exam time", hi: { head: ["EXAM", "KAB HAI?"], line: "Course code daalo, date dekho.", note: "Free. Bina account ke." }, en: { head: ["WHEN IS", "YOUR PAPER?"], line: "Type the course code, see the date.", note: "Free. No account needed." } },
    { key: "campus", who: "Campus life", hi: { head: ["HOSTEL.", "CLASS.", "CAMPUS."], line: "Groups, zaroori numbers, market aur 3D campus, phone par.", note: "Free. Account 18+." }, en: { head: ["HOSTEL.", "CLASS.", "CAMPUS."], line: "Groups, important numbers, a market and the campus in 3D, on your phone.", note: "Free. Accounts from 18." } },
    { key: "ride", who: "Tuk-tuk", rides: true, hi: { head: ["TUK-TUK", "BULAO"], steps: [["App mein tuk-tuk maango", "Kahan se, kahan tak"], ["Map pe aata dekho", "Jab driver haan kar de"], ["Start code batao", "Baithte waqt, driver ko"], ["Cash do", "Kiraya driver se tay karo"]], note: "Account chahiye. Sirf 18+." }, en: { head: ["CALL A", "TUK-TUK"], steps: [["Ask in the app", "From where, to where"], ["Watch it on the map", "Once a driver accepts"], ["Tell the start code", "To the driver, as you get in"], ["Pay in cash", "Agree the fare with the driver"]], note: "Needs an account. 18 and over." } },
  ];
  A.posters = (rides = false) => A.POSTERS.filter((p) => rides || !p.rides);

  // Lines of `text` that fit into `width`, in the font that is set on the canvas.
  A.wrap = (ctx, text, width) => String(text).split(" ").reduce((l, w) => { const t = l.length ? l[l.length - 1] + " " + w : w; if (l.length && ctx.measureText(t).width <= width) l[l.length - 1] = t; else l.push(w); return l; }, []);

  if (typeof document === "undefined") return;

  // Drawn on a sheet 1080 wide and as tall as the shape asks: 1920 for a status, 1528 for A4.
  function draw(canvas, W, H, poster, lang) {
    const ctx = canvas.getContext("2d"), u = W / 1080, h = H / u, p = poster[lang], head = "Anek, Inter, sans-serif", body = "Inter, Anek, sans-serif";
    canvas.width = W; canvas.height = H; ctx.scale(u, u);
    const box = (x, y, w, ht, r, fill) => { ctx.beginPath(); ctx.roundRect(x, y, w, ht, r); ctx.fillStyle = fill; ctx.fill(); };
    const say = (t, x, y, weight, size, colour, family = body) => { ctx.font = `${weight} ${size}px ${family}`; ctx.fillStyle = colour; ctx.fillText(t, x, y); };
    ctx.fillStyle = "#2a100b"; ctx.fillRect(0, 0, 1080, h); ctx.textBaseline = "alphabetic";
    ctx.beginPath(); ctx.arc(92, 104, 22, Math.PI, 0); ctx.fillStyle = "#ffc83d"; ctx.fill();
    say("Pantnagar Campus app", 130, 104, 700, 34, "#fff3e4");
    // The headline, as large as its longest line allows.
    ctx.font = `800 200px ${head}`; const size = Math.min(230, (200 * 940) / Math.max(...p.head.map((t) => ctx.measureText(t).width)));
    let y = 130;
    p.head.forEach((t, i) => { y += size * 0.95; say(t, 70, y, 800, size, i === p.head.length - 1 ? "#ffc83d" : "#fff3e4", head); });
    y += 40;
    if (p.line) { ctx.font = `600 46px ${body}`; for (const t of A.wrap(ctx, p.line, 940)) { y += 60; say(t, 70, y, 600, 46, "#dbb8a0"); } y += 24; }
    for (const [i, [a, b]] of (p.steps || []).entries()) {
      box(70, y, 940, 116, 28, "#4a1d10"); ctx.beginPath(); ctx.arc(140, y + 58, 38, 0, 2 * Math.PI); ctx.fillStyle = "#e2572f"; ctx.fill();
      ctx.textAlign = "center"; say(String(i + 1), 140, y + 74, 800, 46, "#fff"); ctx.textAlign = "left";
      say(a, 206, y + 54, 750, 40, "#fff3e4"); say(b, 206, y + 94, 500, 28, "#dbb8a0"); y += 130;
    }
    // Our rising sun and a road, in whatever room is left above the foot.
    const foot = h - 270, r = Math.min(400, foot - y - 60);
    if (r > 90) {
      for (const [k, fill] of [[1, "#e2572f"], [0.68, "#f29537"], [0.36, "#ffc83d"]]) { ctx.beginPath(); ctx.arc(540, foot - 30, r * k, Math.PI, 0); ctx.fillStyle = fill; ctx.fill(); }
      ctx.setLineDash([46, 30]); ctx.lineWidth = 10; ctx.strokeStyle = "#fff3e4"; ctx.beginPath(); ctx.moveTo(70, foot - 16); ctx.lineTo(1010, foot - 16); ctx.stroke(); ctx.setLineDash([]);
    }
    const q = window.qrcode(0, "M"); q.addData(A.SHARE_URL); q.make(); const n = q.getModuleCount(), cell = Math.floor(200 / n), side = cell * n, top = h - 250;
    box(70, top, 220, 220, 20, "#fff"); ctx.fillStyle = "#2a100b";
    for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) if (q.isDark(row, col)) ctx.fillRect(70 + (220 - side) / 2 + col * cell, top + (220 - side) / 2 + row * cell, cell, cell);
    say(p.note, 324, top + 48, 750, 36, "#fff3e4");
    WORDS[lang].foot.forEach((t, i) => say(t, 324, top + 98 + i * 40, 500, 29, "#dbb8a0"));
    say(A.SHARE_URL.replace(/^https:\/\/|\/$/g, ""), 324, top + 204, 700, 29, "#ffc83d");
  }

  A.spreadScreens = ({ S, app, page, esc, share, download, toast }) => {
    const SIZES = { status: [1080, 1920], a4: [1240, 1754] };
    // Tuk-tuk texts and their poster show only while booking is open for everybody: the owner's switch, asked of the server.
    // A guest cannot ask it, so a guest is not shown them unless the app has already heard "open".
    let open = false, run = 0;
    const show = async (q, rides) => {
      const lang = q && q.get("l") === "en" ? "en" : "hi", list = A.messages(lang, rides), posters = A.posters(rides), at = location.hash, n = ++run;
      page("Share the app", `<p>Ready messages and posters. Nothing goes anywhere until you pick who gets it. In a group, ask its admin first.</p>
        <nav class="segs" aria-label="Language">${[["hi", "Hinglish"], ["en", "English"]].map(([k, t]) => `<a href="#share?l=${k}"${k === lang ? ' aria-current="page"' : ""}>${t}</a>`).join("")}</nav>
        <h2>Messages</h2>${list.map((m, i) => `<div class="card"><b>${esc(m.who)}</b><p class="spread">${esc(m.text)}</p><div class="acts"><button class="btn" data-send="${i}">Share</button><button class="btn" data-copy="${i}">Copy</button></div></div>`).join("")}
        <h2>Posters</h2>${posters.map((p, i) => `<div class="card"><b>${esc(p.who)}</b><canvas class="poster" data-poster="${i}" role="img" aria-label="${esc(p[lang].head.join(" ") + " " + (p[lang].line || ""))}"></canvas><div class="acts"><button class="btn" data-pic="${i}" data-size="status">Share for status</button><button class="btn" data-pic="${i}" data-size="a4">A4 to print</button></div></div>`).join("")}`);
      for (const b of app.querySelectorAll("[data-send]")) b.onclick = () => share("Pantnagar Campus", list[+b.dataset.send].text);
      for (const b of app.querySelectorAll("[data-copy]")) b.onclick = async () => { try { await navigator.clipboard.writeText(list[+b.dataset.copy].text); toast("Copied."); } catch { toast("Could not copy."); } };
      // A canvas does not wait for a font, so the app's two fonts are asked for first.
      try { await Promise.all([document.fonts.load("800 100px Anek"), document.fonts.load("600 100px Inter")]); } catch { /* the phone's own font is drawn */ }
      if (n !== run || location.hash !== at) return;
      for (const c of app.querySelectorAll("[data-poster]")) draw(c, ...SIZES.status, posters[+c.dataset.poster], lang);
      for (const b of app.querySelectorAll("[data-pic]")) b.onclick = () => {
        const p = posters[+b.dataset.pic], size = b.dataset.size, c = document.createElement("canvas"), name = `pantnagar-campus-${p.key}-${size}.png`;
        draw(c, ...SIZES[size], p, lang);
        c.toBlob(async (blob) => {
          if (!blob) { toast("Could not make the picture on this phone."); return; }
          const file = new File([blob], name, { type: "image/png" });
          try { if (size === "status" && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; } } catch (e) { if (e.name === "AbortError") return; }
          download(name, "image/png", blob);
        }, "image/png");
      };
    };
    S.share = async (_, q) => {
      const at = location.hash, R = (window.TukTuk || {}).rides;
      show(q, open);
      if (!R || !R.open || A.guest()) return;
      let now; try { now = !!(await R.open()); } catch { return; }
      if (now !== open && location.hash === at) { open = now; show(q, open); }
    };
  };
})();
