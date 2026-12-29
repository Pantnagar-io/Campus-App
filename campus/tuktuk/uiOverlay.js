/* Tuk-tuk rides: what the student's and the driver's screens share. The look, the sheet at the bottom, markers on the map, dialogs,
   the phone's position, sound, vibration and keeping the screen on. The screens: rideStudent.js and rideDriver.js.
   Who may do what, and in which state a ride is, is decided by the server behind TT.rides, never here. */
(() => {
  "use strict";
  const TT = (window.TukTuk = window.TukTuk || {});
  TT.parseHash = (h) => {
    const m = String(h).match(/^#(student|driver)(?:\?(.*))?$/);
    if (!m) return null;
    return { role: m[1], auto: (new URLSearchParams(m[2] || "").get("auto") || "").toUpperCase().slice(0, 14) };
  };

  const line = (d, w = 2.2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = (TT.icons = {
    x: line('<path d="M6 6l12 12M18 6L6 18"/>'), back: line('<path d="M15 5l-7 7 7 7"/>', 2.4), find: line('<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>', 2.6),
    past: line('<path d="M4 12a8 8 0 1 0 2.600-5.900M4 4.500V9h4.500M12 8v4.500l3 2"/>'), place: line('<path d="M12 21c-4.500-5-7-8-7-11.500a7 7 0 0 1 14 0C19 13 16.500 16 12 21z"/><circle cx="12" cy="9.500" r="2.300"/>'),
    aim: line('<circle cx="12" cy="12" r="6.500"/><circle cx="12" cy="12" r="1.600" fill="currentColor"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3"/>', 2), map: line('<path d="M9 4L3.500 6.500v13L9 17l6 2.500 5.500-2.500V4L15 6.500zM9 4v13M15 6.500v13"/>'), star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.800l2.800 5.900 6.400.8-4.700 4.500 1.200 6.400L12 17.300l-5.700 3.100 1.200-6.400L2.800 9.500l6.400-.8z"/></svg>',
    clock: line('<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5.200l3.400 2"/>', 2.4), go: line('<path d="M5 12h13M12.500 5.500L19 12l-6.500 6.500"/>', 2.8),
    // Our tuk-tuk from the side.
    side: '<svg viewBox="0 0 96 68" aria-hidden="true"><ellipse cx="50" cy="63.500" rx="40" ry="3.500" fill="#12142e" opacity=".16"/><path d="M57 21h13l10.500 20H57z" fill="#dcecff"/><path d="M20 27h5v10h17v6H20z" fill="#9e1c33"/><path d="M9 18h10v26H9zM43 19h4v25h-4z" fill="#2148c7"/><path d="M71 20l11.500 22" stroke="#2148c7" stroke-width="4" stroke-linecap="round"/><path d="M69 42l-6-7h-4" stroke="#12142e" stroke-width="2.500" fill="none" stroke-linecap="round"/><path d="M8 21c0-9 5-14 14-14h34c9 0 14 4 17 11l1.500 4H8z" fill="#ffc83d"/><path d="M8 18.500h65.500l1.500 3.500H8z" fill="#e8a600"/><path d="M8 42h37l4 9h13l4-9h16c6 0 9 3 9 8v3c0 2-1 3-3 3H12c-3 0-4-2-4-4z" fill="#2148c7"/><path d="M8 46h38l1.500 3H8z" fill="#ffc83d"/><circle cx="87" cy="47.500" r="3" fill="#fff3c4"/><g fill="#12142e"><circle cx="25" cy="55.500" r="8.500"/><circle cx="78" cy="55.500" r="8.500"/></g><g fill="#c9cfe4"><circle cx="25" cy="55.500" r="3.500"/><circle cx="78" cy="55.500" r="3.500"/></g></svg>',
    // Seen from above with the front wheel at the top, so it can be turned the way it is going.
    tuk: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M20.5 2.5h7v7h-7zM5 29h6v12H5zM37 29h6v12h-6z" fill="#12142e" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/><path d="M20 7h8c2 0 3 1 4 2.5l5.5 9c.4.7.5 1.3.5 2V42c0 2-1.5 3.5-3.5 3.5h-21C11.5 45.5 10 44 10 42V20.5c0-.7.1-1.3.5-2l5.5-9C17 8 18 7 20 7z" fill="#2148c7" stroke="#fff" stroke-width="2.5"/><path d="M17.5 11.5h13l4 7h-21z" fill="#cfe6ff"/><rect x="13" y="20.5" width="22" height="22" rx="2.5" fill="#ffc83d"/><path d="M13 27.8h22M13 35.2h22" stroke="#12142e" stroke-opacity=".3" stroke-width="1.6"/></svg>',
    pin: '<svg viewBox="0 0 32 44" aria-hidden="true"><path d="M16 42.500C7 31 2 24 2 16a14 14 0 0 1 28 0c0 8-5 15-14 26.500z" fill="var(--pin,#c4122f)" stroke="#fff" stroke-width="2.500"/><circle cx="16" cy="16" r="5.500" fill="#fff"/></svg>',
  });
  // A map pin with a buransh flower in it, standing on the hills.
  const PIN_ART = `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="pR" x1=".2" x2=".7" y2="1"><stop stop-color="#ff5a68"/><stop offset=".5" stop-color="#d3142f"/><stop offset="1" stop-color="#8e0a26"/></linearGradient><linearGradient id="pY" x1=".2" x2=".7" y2="1"><stop stop-color="#ffe382"/><stop offset="1" stop-color="#f09a14"/></linearGradient></defs><path d="M2 58L16 40L22 46L33 32L44 45L50 39L62 58Z" fill="#4a5282"/><path d="M33 32L27 39.700L31 38L33 41.500L36 38.500L39.500 39.700ZM16 40L12 45.200L15.500 44L18 46.500L19.500 43.500Z" fill="#eef3ff"/><path d="M2 58q30-9 60 0Z" fill="#2e8a4e"/><path d="M32 53C21 38 15 31 15 21A17 17 0 0 1 49 21C49 31 43 38 32 53Z" fill="url(#pY)"/><circle cx="32" cy="21" r="12.500" fill="#fffaf0"/>${[0, 72, 144, 216, 288].map((r) => `<path transform="translate(32 21) rotate(${r}) scale(1.080)" d="M0 0C-3.600-1.600-5.200-5-4.300-7.700C-3.700-9.500-2.100-9.300-1.500-9.900C-.8-10.700.9-10.600 1.600-9.800C2.400-9.200 3.900-9.300 4.300-7.600C5.100-4.900 3.500-1.500 0 0Z" fill="url(#pR)" stroke="#fffaf0" stroke-width=".4"/>`).join("")}<g stroke="#ffe9c2" stroke-width=".7" stroke-linecap="round"><path d="M32 21l3-3.500M32 21l.8-5M32 21l-3.500-2.200"/></g><circle cx="32" cy="21" r="2" fill="#7a0720"/></svg>`;

  // Sizes are drawn at --z (0.88 on a phone), so 56 here is 49 px under the finger.
  const CSS = `
  .tt { --t-bg:#fff; --t-ink:#12142e; --t-dim:#545873; --t-line:#d3d8e6; --t-soft:#e8ecf6; --t-go:#0c6b43; --t-warn:#a14400; --t-stop:#b8251c; --t-me:#2148c7; --t-lamp:#ffc83d; --t-dark:#17152e;
    position:fixed; inset:0; z-index:20; pointer-events:none; overflow:hidden; color:var(--t-ink); font:450 17px/1.36 Anek,system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Noto Sans Devanagari",sans-serif; }
  @media (prefers-color-scheme: dark) { .tt { --t-bg:#14173a; --t-ink:#f1f2ff; --t-dim:#afb4d2; --t-line:#2f3360; --t-soft:#22264f; --t-go:#157a4c; --t-warn:#ffb066; --t-stop:#ff9a8c; --t-me:#8fa9ff; } }
  .tt * { box-sizing:border-box; } .tt [hidden] { display:none !important; } .tt button, .tt input, .tt textarea { font:inherit; color:inherit; } .tt button { cursor:pointer; touch-action:manipulation; } .tt button:disabled { opacity:.55; }
  .tt :focus-visible { outline:3px solid var(--t-me); outline-offset:2px; } .tt h2:focus { outline:0; }
  .tt-top, .tt-sheet, .tt-full, .tt-toast, .tt-card { zoom:var(--z,1); pointer-events:auto; }
  .tt-marks { position:absolute; inset:0; z-index:0; isolation:isolate; }
  .tt-top { position:absolute; left:10px; right:10px; top:calc(10px + env(safe-area-inset-top,0px)); pointer-events:none; } .tt-top button, .tt-top a, .tt-net, .tt-next { pointer-events:auto; }
  .tt-bar { display:flex; align-items:center; gap:8px; } .tt-bar > * { box-shadow:0 2px 12px rgba(0,0,0,.24); } .tt-bar .gap { flex:1; box-shadow:none; } .tt-bar .tt-x { background:var(--t-bg); }
  .tt-pill { min-height:56px; padding:0 18px; border:0; border-radius:99px; background:var(--t-bg); color:var(--t-ink); font-weight:700; font-size:17px !important; line-height:1.1; white-space:nowrap; }
  .tt-x { border:0; background:var(--t-soft); width:56px; height:56px; display:grid; place-items:center; border-radius:50%; flex:none; color:inherit; } .tt-x svg { width:24px; height:24px; }
  .tt a.tt-sos { flex:none; min-width:60px; height:56px; padding:0 13px; border-radius:99px; display:grid; place-items:center; background:#b8251c; color:#fff; font-size:20px; font-weight:780; text-decoration:none; }
  .tt-net { margin-top:8px; padding:11px 16px; border-radius:20px; background:#7a3300; color:#fff; font-weight:640; font-size:16px; line-height:1.3; box-shadow:0 2px 12px rgba(0,0,0,.18); }
  .tt-sheet { position:absolute; left:0; right:0; bottom:0; max-height:min(70%, calc(100% - 150px)); overflow:auto; overscroll-behavior:contain; background:var(--t-bg); border-radius:30px 30px 0 0; box-shadow:0 -6px 30px #05061f47; padding:22px 18px calc(14px + env(safe-area-inset-bottom,0px)); } .tt-sheet.pull { transition:none; }
  .tt-grab { position:relative; z-index:1; display:block; width:100%; height:56px; margin:-22px 0 -30px; border:0; background:none; touch-action:none; } .tt-grab::before { content:""; position:absolute; left:50%; top:9px; width:46px; height:5px; margin-left:-23px; border-radius:9px; background:var(--t-dim); opacity:.55; } .tt-sheet.low .tt-more { display:none; }
  @media (min-width:761px) { .tt-sheet { left:16px; right:auto; width:420px; bottom:16px; border-radius:30px; } }
  .tt h2 { font-size:26px; line-height:1.08; font-weight:780; font-stretch:112%; letter-spacing:-.02em; margin:0; overflow-wrap:anywhere; } .tt h2 small { display:block; font-size:17px; font-weight:600; letter-spacing:0; font-stretch:100%; line-height:1.25; margin-top:4px; }
  .tt h3 { font-size:18px; font-weight:680; margin:18px 0 4px; } .tt p { margin:8px 0 0; } .tt .dim { color:var(--t-dim); font-size:16px; } .tt .err { color:var(--t-stop); font-weight:640; }
  .tt-big { display:grid; place-items:center; align-content:center; width:100%; min-height:66px; margin-top:16px; padding:8px 14px; border:0; border-radius:99px; background:var(--t-lamp); color:var(--t-dark) !important; font-size:21px !important; font-weight:720 !important; line-height:1.15; text-align:center; text-decoration:none; }
  .tt-big small { display:block; font-size:16px; font-weight:600; } .tt-big.go { background:#0c6b43; color:#fff !important; } .tt-big.stop { background:#b8251c; color:#fff !important; }
  .tt-act { display:flex; gap:8px; margin-top:12px; } .tt-act > * { flex:1; display:grid; place-items:center; min-height:56px; padding:6px 10px; border:0; border-radius:99px; background:var(--t-soft); color:var(--t-ink); font-weight:640; font-size:16.500px; line-height:1.15; text-align:center; text-decoration:none; } .tt-act .stop { color:var(--t-stop); }
  .tt-foot { display:flex; justify-content:center; align-items:center; margin:4px 0 -8px; } .tt-foot .tt-free { margin:0 auto 0 0 !important; } .tt-foot button { white-space:nowrap; padding:0 6px 0 10px; } .tt-foot button, .tt-foot a { min-height:56px; border:0; background:none; padding:0 14px; color:var(--t-me); font-weight:640; display:grid; place-items:center; text-decoration:none; }
  .tt-where { display:flex; align-items:center; gap:13px; width:100%; min-height:74px; border:0; border-radius:24px; background:var(--t-lamp); color:var(--t-dark) !important; padding:0 9px 0 20px; font-size:25px !important; font-weight:760 !important; text-align:left; } .tt-where svg { width:27px; height:27px; flex:none; } .tt-where i { margin-left:auto; display:flex; align-items:center; gap:7px; font-style:normal; font-size:17px; font-weight:680; background:var(--t-dark); color:#fff; border-radius:99px; padding:10px 15px 10px 12px; } .tt-where i svg { width:19px; height:19px; }
  .tt-rows .far { margin-left:auto; flex:none; padding-left:8px; color:var(--t-dim); font-weight:600; font-size:16px; } .tt-rows em { flex:none; width:44px; height:44px; border-radius:50%; background:var(--t-soft); display:grid; place-items:center; } .tt-rows em svg { color:var(--t-ink); }
  .tt-free { display:flex; align-items:center; gap:9px; font-weight:640; margin:0 0 12px !important; } .tt-free i, .tt-dot { width:11px; height:11px; border-radius:50%; background:#1c9a5f; flex:none; } .tt-free.none i { background:#8a8fae; }
  .tt-rows { list-style:none; margin:6px 0 0; padding:0; } .tt-rows li + li { border-top:1px solid var(--t-line); } .tt-rows button { display:flex; align-items:center; gap:14px; width:100%; min-height:60px; padding:8px 2px; border:0; background:none; text-align:left; } .tt-rows svg { width:23px; height:23px; flex:none; color:var(--t-dim); } .tt-rows b { display:block; font-size:18.500px; font-weight:640; line-height:1.2; overflow-wrap:anywhere; } .tt-rows small { display:block; color:var(--t-dim); font-size:15.500px; }
  .tt-way { position:relative; background:var(--t-soft); border-radius:24px; margin-top:12px; padding:2px 16px; } .tt-way > * { display:block; width:100%; min-height:58px; border:0; background:none; text-align:left; padding:9px 0 9px 26px; position:relative; } .tt-way > * + * { border-top:1px solid var(--t-line); } .tt-way small { display:block; color:var(--t-dim); font-size:14.500px; line-height:1.2; } .tt-way b { display:block; font-size:18px; font-weight:660; line-height:1.2; overflow-wrap:anywhere; }
  .tt-way > ::before { content:""; position:absolute; left:2px; top:50%; width:13px; height:13px; margin-top:-7px; border-radius:50%; background:#0c6b43; box-shadow:0 0 0 2px var(--t-bg); } .tt-way > :last-child::before { background:#c4122f; border-radius:3px; }
  .tt-pick4 { display:flex; align-items:center; gap:7px; margin-top:12px; } .tt-pick4 span { margin-right:auto; font-weight:640; line-height:1.15; } .tt-pick4 button { width:56px; height:56px; flex:none; border:0; border-radius:50%; background:var(--t-soft); font-size:20px; font-weight:700; } .tt [aria-pressed=true] { background:var(--t-ink) !important; color:var(--t-bg) !important; }
  .tt-facts { display:flex; gap:14px; margin-top:12px; font-weight:640; } .tt-cash { background:var(--t-soft); border-radius:20px; padding:12px 16px; margin-top:12px !important; font-weight:640; line-height:1.3; }
  .tt-car { display:flex; align-items:center; gap:12px; border:2.500px solid var(--t-ink); border-radius:24px; padding:8px 14px 8px 8px; } .tt-car > svg { width:88px; height:62px; flex:none; } .tt-car span { min-width:0; } .tt-car b { display:block; font-size:21px; font-weight:740; line-height:1.15; } .tt-car small { display:block; color:var(--t-dim); font-size:15.500px; line-height:1.25; } .tt-car .r { margin-left:auto; text-align:right; flex:none; }
  .tt-bar2 { height:9px; border-radius:9px; background:var(--t-soft); margin:16px 0 4px; } .tt-bar2 i { display:block; height:100%; min-width:9px; border-radius:9px; background:#2148c7; transition:width 1s linear; } @media (prefers-color-scheme: dark) { .tt-bar2 i, .tt-look i { background:var(--t-me) !important; } }
  .tt-who { display:flex; align-items:center; gap:12px; margin-top:14px; } .tt-who > span { min-width:0; } .tt-who > span b { display:block; font-size:20px; font-weight:680; line-height:1.15; overflow-wrap:anywhere; } .tt-who > span small { color:var(--t-dim); font-size:15.500px; } .tt-face { width:54px; height:54px; border-radius:50%; background:#2148c7; color:#fff; display:grid; place-items:center; font-size:25px; font-weight:740; flex:none; }
  .tt-plate { margin-left:auto; flex:none; background:var(--t-lamp); color:var(--t-dark); border:2.500px solid var(--t-dark); border-radius:10px; padding:6px 10px; font-size:19px; font-weight:780; letter-spacing:.02em; white-space:nowrap; } .tt-plate.xl { display:block; width:100%; margin:12px 0 0; padding:9px 8px; border-width:3.500px; border-radius:18px; font-size:min(46px, 12.500vw); line-height:1.05; text-align:center; font-stretch:105%; }
  .tt-code { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-top:14px; font-weight:640; line-height:1.2; } .tt-code strong { display:flex; gap:7px; flex:none; } .tt-code strong i { width:46px; height:54px; border-radius:14px; display:grid; place-items:center; background:var(--t-soft); font-style:normal; font-size:30px; font-weight:780; font-variant-numeric:tabular-nums; } .tt-code.on { display:block; text-align:center; } .tt-code.on strong { justify-content:center; margin-top:8px; } .tt-code.on strong i { width:66px; height:74px; border-radius:18px; background:var(--t-lamp); color:var(--t-dark); font-size:46px; }
  .tt-quiet { display:flex; justify-content:center; margin:8px 0 -8px; } .tt-quiet button { flex:1; min-height:56px; border:0; background:none; color:var(--t-dim); font-weight:640; font-size:16.500px; line-height:1.15; } .tt-quiet .stop { color:var(--t-stop); }
  .tt-look { height:8px; border-radius:9px; background:var(--t-soft); overflow:hidden; margin-top:16px; } .tt-look i { display:block; width:38%; height:100%; border-radius:9px; background:#2148c7; animation:tt-run 1.500s ease-in-out infinite alternate; } @keyframes tt-run { from { transform:translateX(-20%); } to { transform:translateX(185%); } }
  .tt-stars { display:flex; justify-content:center; gap:4px; margin:14px 0 4px; } .tt-stars button { width:60px; height:60px; border:0; background:none !important; padding:6px; max-width:20%; } .tt-stars svg { width:100%; height:100%; fill:var(--t-soft); stroke:var(--t-dim); stroke-width:1.300; stroke-linejoin:round; } .tt-stars .on svg { fill:var(--t-lamp); stroke:#8a5a00; }
  .tt input, .tt textarea { width:100%; min-height:58px; border:0; border-radius:18px; background:var(--t-soft); padding:12px 16px; font-size:18px; margin-top:5px; } .tt ::placeholder { color:var(--t-dim); opacity:1; } .tt label { display:block; font-weight:640; margin-top:14px; } .tt input[name=tag] { text-transform:uppercase; font-weight:700; }
  .tt label.tt-paper { display:flex; align-items:center; gap:12px; min-height:68px; margin-top:8px; padding:8px 14px; border-radius:18px; background:var(--t-soft); line-height:1.2; cursor:pointer; position:relative; } .tt-paper img { width:52px; height:52px; object-fit:cover; border-radius:12px; flex:none; } .tt-paper span { flex:1; min-width:0; } .tt-paper small { display:block; font-weight:450; } .tt-paper em { font-style:normal; font-weight:700; font-size:15px; text-align:right; max-width:42%; } .tt-paper.have { box-shadow:inset 0 0 0 2.500px #0c6b43; } .tt .tt-paper input { position:absolute; inset:0; width:100%; height:100%; margin:0; padding:0; opacity:0; cursor:pointer; } .tt-paper:focus-within { outline:3px solid var(--t-ink); outline-offset:2px; }
  .tt-opts label { display:flex; align-items:center; gap:14px; min-height:58px; margin:8px 0 0; padding:6px 16px; border-radius:18px; background:var(--t-soft); line-height:1.2; } .tt-opts input { width:24px; height:24px; min-height:0; margin:0; padding:0; flex:none; accent-color:#2148c7; }
  .tt-full { position:absolute; inset:0; z-index:5; background:var(--t-bg); display:flex; flex-direction:column; padding:calc(10px + env(safe-area-inset-top,0px)) 16px calc(14px + env(safe-area-inset-bottom,0px)); overflow:auto; } .tt-full header { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:10px; } .tt-full .list { overflow:auto; flex:1; min-height:120px; } .tt-two { position:relative; } .tt-two label { display:block; position:relative; margin:0 0 8px; } .tt-two input { margin:0; padding-left:46px; font-weight:600; } .tt-two input:focus { outline:0; box-shadow:inset 0 0 0 2.500px var(--t-ink); } .tt-two label::before { content:""; position:absolute; z-index:1; left:18px; top:23px; width:13px; height:13px; border-radius:50%; background:var(--t-ink); } .tt-two label:last-child::before { border-radius:2px; } .tt-two::before { content:""; position:absolute; z-index:1; left:23.500px; top:39px; width:2.500px; height:46px; background:var(--t-ink); } .tt-full .last { padding-top:10px; }
  .tt-over { position:absolute; inset:0; z-index:9; display:grid; align-items:end; background:#05061f99; pointer-events:auto; } .tt-card { width:calc(100% - 20px); max-width:440px; max-height:94%; overflow:auto; margin:0 auto calc(10px + env(safe-area-inset-bottom,0px)); padding:22px 20px 16px; background:var(--t-bg); border-radius:34px; animation:tt-up .28s ease-out; } @keyframes tt-up { from { transform:translateY(40%); opacity:0; } } .tt-card > svg { width:96px; height:96px; margin:-4px auto 2px; display:block; } .tt-card ol { margin:10px 0 0; padding:0; list-style:none; counter-reset:s; } .tt-card li { counter-increment:s; display:flex; gap:12px; align-items:center; line-height:1.3; padding:6px 0; } .tt-card li::before { content:counter(s); flex:none; width:32px; height:32px; border-radius:50%; background:#c4122f; color:#fff; display:grid; place-items:center; font-weight:700; }
  .tt-toast { position:absolute; left:14px; right:14px; margin:auto; top:calc(92px + env(safe-area-inset-top,0px)); width:max-content; max-width:calc(100% - 28px); background:var(--t-ink); color:var(--t-bg); border-radius:20px; padding:12px 18px; font-weight:640; font-size:16px; z-index:12; box-shadow:0 3px 14px rgba(0,0,0,.3); }
  .tt-round { position:absolute; left:50%; z-index:2; width:calc(158px*var(--z,1)); height:calc(158px*var(--z,1)); margin-left:calc(-79px*var(--z,1)); border:calc(7px*var(--z,1)) solid var(--t-bg); border-radius:50%; background:#0c6b43; color:#fff !important; font-size:calc(25px*var(--z,1)) !important; font-weight:760 !important; line-height:1.1; pointer-events:auto; box-shadow:0 6px 24px rgba(0,0,0,.4); padding:0; } .tt-round small { display:block; font-size:calc(16px*var(--z,1)); font-weight:640; margin-top:4px; }
  .tt-next { display:flex; align-items:center; gap:12px; margin-top:8px; padding:10px 16px; border-radius:24px; background:#0c6b43; color:#fff; box-shadow:0 3px 14px rgba(0,0,0,.3); line-height:1.15; } .tt-next strong { flex:none; font-size:27px; font-weight:780; } .tt-next span { min-width:0; font-size:18px; font-weight:660; overflow-wrap:anywhere; } .tt-next small { display:block; font-size:15px; font-weight:600; }
  .tt-slide { position:relative; height:84px; margin-top:14px; border-radius:99px; background:#0c6b43; color:#fff; touch-action:none; user-select:none; -webkit-user-select:none; overflow:hidden; display:grid; place-items:center; padding:0 14px 0 86px; text-align:center; font-size:23px; font-weight:740; line-height:1.12; cursor:grab; } .tt-slide small { display:block; font-size:16px; font-weight:600; } .tt-slide i { position:absolute; left:7px; top:7px; width:70px; height:70px; border-radius:50%; background:#fff; color:#0c6b43; display:grid; place-items:center; transition:transform .25s; } .tt-slide.on i { transition:none; } .tt-slide i svg { width:36px; height:36px; } .tt-slide.sent { opacity:.7; }
  .tt-aim { position:absolute; right:12px; width:calc(60px*var(--z,1)); height:calc(60px*var(--z,1)); border-radius:50%; border:0; background:var(--t-bg); color:var(--t-me) !important; box-shadow:0 2px 10px rgba(0,0,0,.28); display:grid; place-items:center; pointer-events:auto; } .tt-aim svg { width:52%; }
  .tt-osm { position:absolute; left:12px; font-size:10px; color:var(--t-ink); background:var(--t-bg); opacity:.85; border-radius:6px; padding:1px 6px; pointer-events:auto; text-decoration:none; max-width:calc(100% - 90px); }
  .tt-mid { position:absolute; left:50%; width:40px; height:55px; margin:-54px 0 0 -20px; filter:drop-shadow(0 3px 3px rgba(0,0,0,.35)); }
  .tt-mk { position:absolute; left:0; top:0; will-change:transform; } .tt-mk > i { position:absolute; display:grid; place-items:center; } .tt-mk em { position:absolute; left:0; transform:translateX(-50%); white-space:nowrap; font-style:normal; background:#12142ee6; color:#fff; border-radius:99px; padding:3px 10px; font-size:13px; font-weight:640; } .tt-mk em { max-width:calc(100vw - 16px); overflow:hidden; text-overflow:ellipsis; } .tt-mk em:empty { display:none; }
  .tt-mk.tuk > i { width:52px; height:52px; left:-26px; top:-26px; filter:drop-shadow(0 2px 3px rgba(0,0,0,.45)); } .tt-mk.tuk em { top:29px; } .tt-mk.spot > i { width:22px; height:22px; left:-11px; top:-11px; border-radius:50%; background:#ffc83d; border:3px solid #17152e; } .tt-mk.spot::before { content:""; position:absolute; left:-32px; top:-32px; width:64px; height:64px; border-radius:50%; background:#ffc83d55; } .tt-mk.old { opacity:.45; } .tt-mk.mine::before { content:""; position:absolute; left:-33px; top:-33px; width:66px; height:66px; border-radius:50%; background:#ffc83d88; animation:tt-pulse 1.800s ease-out infinite; } .tt-mk.mine em { background:#ffc83d; color:#17152e; }
  .tt-mk.pin > i { width:32px; height:44px; left:-16px; top:-43px; filter:drop-shadow(0 2px 2px rgba(0,0,0,.35)); } .tt-mk.pin em { top:5px; } .tt-mk.from { --pin:#0c6b43; } .tt-mk.me > i { width:20px; height:20px; left:-10px; top:-10px; border-radius:50%; background:#2148c7; border:3px solid #fff; box-shadow:0 1px 6px rgba(0,0,0,.5); } .tt-mk.me em { top:14px; } .tt-mk.seek::before, .tt-mk.seek::after { content:""; position:absolute; z-index:-1; left:-80px; top:-80px; width:160px; height:160px; border-radius:50%; background:#2148c73b; animation:tt-pulse 2.600s ease-out infinite; } .tt-mk.seek::after { left:-46px; top:-46px; width:92px; height:92px; animation-delay:1.300s; }
  .tt-mk.end > i { width:18px; height:18px; left:-9px; top:-9px; border-radius:50%; background:#12142e; border:5px solid #fff; box-shadow:0 1px 6px rgba(0,0,0,.5); } .tt-mk.end.goal > i { border-radius:4px; } .tt-mk.end em { display:flex; align-items:center; gap:9px; max-width:min(210px, 62vw); width:max-content; white-space:normal; line-height:1.15; font-size:14.500px; padding:7px 13px; border-radius:14px; background:var(--t-bg); color:var(--t-ink); box-shadow:0 2px 10px rgba(0,0,0,.32); } .tt-mk.end em:empty { display:none; } .tt-mk.end em b { flex:none; margin:-7px 0 -7px -13px; padding:7px 9px; border-radius:14px 0 0 14px; align-self:stretch; display:grid; place-items:center; align-content:center; background:#12142e; color:#fff; font-size:18px; font-weight:780; line-height:.95; } .tt-mk.end em b small { display:block; font-size:11.500px; font-weight:640; } .tt-mk.end.up em { bottom:16px; } .tt-mk.end.dn em { top:16px; } @keyframes tt-pulse { from { transform:scale(.35); opacity:1; } to { transform:scale(1.400); opacity:0; } }
  /* The driver: a phone in a holder in bright sun, so everything is larger. */
  .tt[data-role=driver] { font-size:18px; } .tt[data-role=driver] h2 { font-size:26px; line-height:1.22; } .tt[data-role=driver] h2 small { font-size:18px; } .tt[data-role=driver] .tt-big { min-height:88px; border-radius:32px; font-size:27px !important; } .tt[data-role=driver] .tt-big small { font-size:18px; } .tt[data-role=driver] .tt-act > * { min-height:60px; }
  .tt-gps { display:flex; align-items:center; gap:9px; width:100%; min-height:56px; padding:8px 14px; margin-bottom:14px; border:0; border-radius:18px; background:var(--t-soft); font-weight:640; font-size:16px !important; line-height:1.25; text-align:left; } .tt-gps.bad { background:#b8251c; color:#fff !important; min-height:58px; } .tt-gps.bad .tt-dot { background:#fff; }
  .tt.offering .tt-top { z-index:11; } .tt-offer { position:absolute; left:0; right:0; bottom:0; z-index:10; pointer-events:auto; zoom:var(--z,1); max-height:calc(100% - 84px); overflow:auto; background:var(--t-bg); border-radius:30px 30px 0 0; border-top:8px solid var(--t-lamp); box-shadow:0 0 0 200vmax #05061f73, 0 -8px 34px #05061f80; padding:12px 16px calc(14px + env(safe-area-inset-bottom,0px)); animation:tt-up .28s ease-out; } @media (min-width:761px) { .tt-offer { left:16px; right:auto; width:420px; } }
  .tt-offer .top { display:flex; align-items:center; gap:12px; } .tt-offer .top h2 { margin-right:auto; font-size:24px !important; } .tt-ring { position:relative; width:72px; height:72px; flex:none; display:grid; place-items:center; font-size:30px; font-weight:780; font-variant-numeric:tabular-nums; } .tt-ring svg { position:absolute; inset:0; width:100%; height:100%; transform:rotate(-90deg); }
  .tt-offer .big { display:flex; align-items:baseline; gap:4px 12px; flex-wrap:wrap; margin:8px 0 0; font-size:40px; font-weight:780; font-stretch:112%; letter-spacing:-.02em; line-height:1; } .tt-offer .big small { font-size:17px; font-weight:640; letter-spacing:0; font-stretch:100%; color:var(--t-dim); } .tt-offer .tt-way b { font-size:21px; } .tt-offer .tt-big { margin-top:12px; } .tt-offer p { line-height:1.3; }
  .tt-dots { display:flex; justify-content:center; gap:10px; margin:12px 0; } .tt-dots i { width:52px; height:58px; border-radius:16px; background:var(--t-soft); display:grid; place-items:center; font-style:normal; font-size:32px; font-weight:780; } .tt-dots.no { animation:tt-shake .35s; } .tt-dots.no i { background:#b8251c; color:#fff; } @keyframes tt-shake { 25% { transform:translateX(-10px); } 60% { transform:translateX(10px); } } .tt-keys { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; } .tt-keys button { min-height:62px; border:0; border-radius:20px; background:var(--t-soft); font-size:28px; font-weight:720; } .tt-keys svg { width:28px; height:28px; }
  .tt.over .tt-aim, .tt.over .tt-osm { display:none; }
  @media (max-height:640px) { .tt-sheet { max-height:calc(100% - 100px); } .tt[data-role=driver] .tt-offer .tt-big { min-height:74px; } .tt-keys button { min-height:56px; } }
  @media (prefers-reduced-motion:reduce) { .tt *, .tt *::before { animation:none !important; } }`;

  const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstChild; };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  TT.kept = { get(k) { try { return JSON.parse(localStorage.getItem("tuktuk-" + k)); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem("tuktuk-" + k) : localStorage.setItem("tuktuk-" + k, JSON.stringify(v)); } catch { /* private mode: forgotten when the page closes */ } } };
  TT.metres = (d) => (d < 950 ? Math.max(10, Math.round(d / 10) * 10) + " m" : (d / 1000).toFixed(1) + " km");
  const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent), gps = () => TT.fakeGps || navigator.geolocation;

  // Sound may only start after the person has touched the page once; `ready` says whether it can be heard.
  let tone = null;
  TT.sound = {
    wake() { try { tone = tone || new AudioContext(); if (tone.state !== "running") tone.resume().catch(() => {}); } catch { /* no sound on this phone */ } },
    ready: () => !!tone && tone.state === "running",
    beep(notes = [660, 880, 660, 880]) { if (!TT.sound.ready()) return; const t = tone.currentTime; notes.forEach((f, i) => { const o = tone.createOscillator(), g = tone.createGain(); o.type = "triangle"; o.frequency.value = f; g.gain.setValueAtTime(0.5, t + i * 0.2); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.2 + 0.19); o.connect(g).connect(tone.destination); o.start(t + i * 0.2); o.stop(t + i * 0.2 + 0.2); }); },
    buzz(p) { if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(p); },
  };
  // Keeps the screen on. fn(false) when the phone cannot, so that the driver is told to do it by hand.
  let lock = null, awake = false;
  TT.awake = async (on, fn = () => {}) => {
    awake = on;
    if (!on) { if (lock) lock.release().catch(() => {}); lock = null; return; }
    if (!("wakeLock" in navigator)) { fn(false); return; }
    if (document.hidden || (lock && !lock.released)) return;
    try { lock = await navigator.wakeLock.request("screen"); fn(true); if (!awake) TT.awake(false); } catch { lock = null; if (!document.hidden) fn(false); }
  };

  TT.createUI = ({ map }) => {
    if (!document.getElementById("tt-css")) { const st = document.createElement("style"); st.id = "tt-css"; st.textContent = CSS; document.head.append(st); }
    const geo = map.geo, root = el(`<div class="tt"><div class="tt-marks"></div><i class="tt-mid" hidden>${I.pin}</i>
      <a class="tt-osm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors · Overture · Google</a>
      <button class="tt-aim" aria-label="Show where I am">${I.aim}</button>
      <div class="tt-top"><div class="tt-bar"><a class="tt-x" data-back href="../app/#home" aria-label="Back">${I.back}</a><span class="gap"></span><button class="tt-pill" data-pill hidden></button><button class="tt-x" data-past aria-label="Your rides">${I.past}</button><span class="gap" data-gap2 hidden></span><a class="tt-sos" href="tel:112" aria-label="Emergency: call 112">112</a></div><div class="tt-net" role="status" hidden></div><div class="tt-next" hidden></div></div><button class="tt-round" hidden></button>
      <section class="tt-sheet" aria-live="off" hidden></section><div class="tt-layers"></div><div class="tt-toast" role="status" hidden></div></div>`);
    document.body.append(root);
    const $ = (s) => root.querySelector(s), sheet = $(".tt-sheet"), layers = $(".tt-layers"), net = $(".tt-net"), mid = $(".tt-mid");
    const u = { map, geo, root, $, esc, el, sheet };
    let role = null, name = "", scr = {};
    const hi = (h, e) => (name === "driver" ? h : e);

    let toastT = 0;
    u.toast = (text, ms = 5000) => { const t = $(".tt-toast"); t.textContent = text; t.style.top = $(".tt-top").getBoundingClientRect().bottom / (parseFloat(getComputedStyle(root).getPropertyValue("--z")) || 1) + 10 + "px"; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms); };
    u.say = (e) => (e && e.say ? (e.hi && name === "driver" ? e.hi + " / " + e.say : e.say) : "");
    u.fail = (e) => u.toast(u.say(e) || hi("नहीं हुआ। फिर कोशिश करें। / That did not work. Try again.", "That did not work. Try again."));
    // One button, one request: it cannot be sent twice, and a failure is said in words.
    u.once = async (b, fn) => { if (b.disabled) return; b.disabled = true; try { return await fn(); } catch (e) { u.fail(e); } finally { b.disabled = false; } };
    u.net = (text) => { net.hidden = !text; if (net.textContent !== text) net.textContent = text; };

    // The line at the top of the sheet: tap it, or pull it up or down.
    function grab(b) {
      if (!b) return; let y = null, dy = 0;
      const low = (v) => { sheet.classList.toggle("low", v); b.setAttribute("aria-expanded", !v); sheet.style.transform = ""; u.layout(); };
      b.onpointerdown = (e) => { y = e.clientY; dy = 0; b.setPointerCapture(e.pointerId); };
      b.onpointermove = (e) => { if (y == null) return; dy = e.clientY - y; sheet.style.transform = dy > 0 && !sheet.classList.contains("low") ? `translateY(${dy}px)` : ""; };
      b.onpointerup = b.onpointercancel = () => { if (y == null) return; y = null; if (Math.abs(dy) < 8) sheet.style.transform = ""; else { b.dataset.pulled = 1; setTimeout(() => { delete b.dataset.pulled; }, 60); low(dy > 24 || (dy > -24 && sheet.classList.contains("low"))); } };
      b.onclick = () => { if (!b.dataset.pulled) low(!sheet.classList.contains("low")); };
    }
    // One large action that needs a slide, so that a pocket or a bump does not do it. `fn` is a promise; when it fails, the knob goes back.
    u.slide = (box, fn) => {
      if (!box || box.dataset.on) return; box.dataset.on = 1; const k = box.querySelector("i"); let x = null, d = 0;
      const z = () => box.getBoundingClientRect().width / box.offsetWidth || 1, end = () => box.offsetWidth - k.offsetWidth - 14, put = (v) => { k.style.transform = `translateX(${v}px)`; };
      box.onpointerdown = (e) => { if (box.classList.contains("sent")) return; TT.sound.wake(); x = e.clientX; d = 0; box.setPointerCapture(e.pointerId); box.classList.add("on"); };
      box.onpointermove = (e) => { if (x == null) return; d = Math.max(0, Math.min(end(), (e.clientX - x) / z())); put(d); };
      box.onpointerup = box.onpointercancel = async (e) => { if (x == null) return; x = null; box.classList.remove("on"); if (e.type !== "pointerup" || d < end() * 0.8) { put(0); return; } put(end()); box.classList.add("sent"); TT.sound.buzz(60); try { await fn(); } catch (err) { u.fail(err); } finally { box.classList.remove("sent"); put(0); } };
    };
    u.strip = (html) => { const n = $(".tt-next"); n.hidden = !html; if (n.dataset.h !== html) { n.dataset.h = html; n.innerHTML = html; } };
    u.round = (html, fn) => { const b = $(".tt-round"); if (b.hidden === !html && (b.dataset.h || "") === html) return; b.hidden = !html; b.dataset.h = html; if (html) { b.innerHTML = html; b.onclick = () => { TT.sound.wake(); fn(b); }; } u.layout(); };

    // The sheet is written again only when its key changes, so a tap is not lost when a new position arrives in the middle of it.
    let key = null;
    u.draw = (k, html, on = {}) => {
      if (k !== key) { key = k; sheet.innerHTML = (html.includes("tt-more") ? `<button class="tt-grab" aria-label="${hi("ज़्यादा या कम दिखाएँ / Show more or less", "Show more or less")}" aria-expanded="true"></button>` : "") + html; sheet.hidden = !html; sheet.scrollTop = 0; sheet.classList.remove("low"); grab(sheet.querySelector(".tt-grab")); for (const b of sheet.querySelectorAll("[data-a]")) b.onclick = (e) => { TT.sound.wake(); on[b.dataset.a](b, e); }; }
      layout();
    };
    u.redraw = () => { key = null; };
    u.text = (sel, s) => { for (const n of root.querySelectorAll(sel)) if (n.textContent !== String(s)) n.textContent = s; };
    let was = "";
    function layout() {
      const z = parseFloat(getComputedStyle(root).getPropertyValue("--z")) || 1, r = sheet.getBoundingClientRect(), wide = innerWidth > 760, h = sheet.hidden || !r.height ? 0 : innerHeight - r.top, top = $(".tt-top").getBoundingClientRect().bottom, now = [h, top, innerWidth, innerHeight, z].map(Math.round).join();
      if (mid.dataset.on) mid.style.top = map.middle().y + "px";
      if (now === was) return;
      was = now;
      map.setPadding(top + 6, wide ? 0 : h);
      $(".tt-aim").style.display = innerHeight - h - top < 190 ? "none" : ""; $(".tt-aim").style.bottom = (wide ? 24 : h + 12) + "px"; $(".tt-osm").style.bottom = h + 4 + "px"; $(".tt-round").style.bottom = h + 14 + "px";
      if (!map.userMoved() && role && role.look) role.look();
    }
    u.layout = () => { was = ""; layout(); };
    addEventListener("resize", layout);

    // --- Layers over the map: whole pages and cards. The phone's back button closes the upper one. ---
    // A page that was reloaded with a layer open still has its mark in the history; without this the next layer could not be closed.
    history.replaceState(null, "");
    const open = [];
    const closeTop = () => { const l = open.pop(); if (!l) return; l.n.remove(); root.classList.toggle("over", !!open.length); l.done(l.value); };
    addEventListener("popstate", () => { if (open.length && (!history.state || (history.state.tt || 0) < open.length)) closeTop(); });
    const layer = (n) => new Promise((done) => {
      const l = { n, done, value: null }; $(".tt-toast").hidden = true; open.push(l); layers.append(n); root.classList.add("over"); history.pushState({ tt: open.length }, "");
      n.close = (v) => { if (open[open.length - 1] !== l) return; l.value = v == null ? null : v; n.style.display = "none"; history.back(); };   // gone at once: a second tap must not choose something else
      const f = n.querySelector("[autofocus],h2"); if (f) { if (f.tagName === "H2") f.tabIndex = -1; f.focus({ preventScroll: true }); }
    });
    u.page = (title, html, setup) => { const n = el(`<div class="tt-full" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><h2>${esc(title)}</h2><a class="tt-sos" href="tel:112" style="margin-left:auto" aria-label="Emergency: call 112">112</a><button class="tt-x" data-x aria-label="${hi("बंद करें / Close", "Close")}">${I.x}</button></header>${html}</div>`), p = layer(n); n.querySelector("[data-x]").onclick = () => n.close(); setup(n); return p; };
    // Resolves to the data-v of the button that was tapped, or null.
    u.card = (title, html, buttons, { art = "", setup } = {}) => {
      const n = el(`<div class="tt-over"><div class="tt-card" role="dialog" aria-modal="true" aria-label="${esc(title)}">${art}<h2>${title}</h2>${html}${buttons.map(([v, t, c]) => `<button class="${c === "link" ? "" : "tt-big " + (c || "")}" ${c === "link" ? 'style="width:100%;min-height:56px;border:0;background:none;font-weight:640;margin-top:6px"' : ""} data-v="${v}">${t}</button>`).join("")}</div></div>`), p = layer(n);
      for (const b of n.querySelectorAll("[data-v]")) b.onclick = () => n.close(b.dataset.v);
      n.onclick = (e) => { if (e.target === n) n.close(); };
      if (setup) setup(n);
      return p;
    };
    // Accounts from before the age rule are asked once. Runs fn again after a yes; a missing yes to the terms is given in the app.
    u.grown = async (fn) => {
      try { return await fn(); } catch (e) {
        if (e && e.code === "adult") { const v = await u.card(hi("क्या आप 18 साल या उससे बड़े हैं?<small>Are you 18 or older?</small>", "Are you 18 or older?"), `<p>${hi("टुक-टुक की सवारी 18 साल से है।<br>Tuk-tuk rides are for people aged 18 or older.", "Tuk-tuk rides are for people aged 18 or older. We ask this once.")}</p>`, [["y", hi("हाँ, मैं 18 या बड़ा/बड़ी हूँ <small>I am 18 or older</small>", "I am 18 or older")], ["", hi("नहीं / No", "No"), "link"]]); if (!v) return undefined; await u.grown(() => TT.rides.adult()); return fn(); }
        if (e && (e.code === "terms" || e.code === "profile")) { const v = await u.card(hi("पहले ऐप खोलें<small>Open the app first</small>", "One step in the app first"), `<p>${esc(u.say(e))}</p>`, [["y", hi("ऐप खोलें <small>Open the app</small>", "Open the app")], ["", hi("वापस / Back", "Back"), "link"]]); if (v) location.href = "../app/#home"; return undefined; }
        throw e;
      }
    };
    // Is booking open for this person? Only a clear no closes the page; without internet nobody is sent away.
    u.allowed = async () => { try { return !TT.rides.allowed || (await TT.rides.allowed()) !== false; } catch { return null; } };
    // A list of reasons, one of them must be chosen. Resolves to { why, note } or null.
    u.reasons = (title, list, { yes, no, note = "", text = "", cls = "" }) => new Promise((res) => {
      let out = null;
      u.card(title, `${text ? `<p>${text}</p>` : ""}<div class="tt-opts" role="radiogroup">${list.map((t, i) => `<label><input type="radio" name="why" value="${i}"><span>${esc(t)}</span></label>`).join("")}</div>${note ? `<label>${note}<textarea maxlength="300" rows="2"></textarea></label>` : ""}<p class="err" role="alert"></p><button class="tt-big ${cls}" data-go>${yes}</button>`, [["", no, "link"]], { setup(n) {
        n.querySelector("[data-go]").onclick = () => { const c = n.querySelector("input:checked"); if (!c) { n.querySelector(".err").textContent = hi("एक कारण चुनें / Choose a reason", "Choose a reason."); return; } out = { why: list[c.value], note: note ? n.querySelector("textarea").value.trim() : "" }; n.close("go"); };
      } }).then((v) => res(v === "go" ? out : null));
    });
    u.report = async (ride) => {
      const d = name === "driver", l = d ? ["छात्र नहीं आया / Nobody came", "बुरा बर्ताव / Rude or threatening", "पैसे नहीं दिए / Did not pay", "कुछ और / Something else"] : ["Unsafe driving", "Rude or threatening", "Asked for more than we agreed", "Not the driver or tuk-tuk shown", "Something else"];
      const r = await u.reasons(hi("शिकायत करें<small>Report a problem</small>", "Report a problem"), l, { yes: hi("भेजें <small>Send</small>", "Send"), no: hi("वापस / Back", "Back"), note: hi("क्या हुआ? / What happened?", "What happened?"), text: hi("खतरा हो तो अभी <a href='tel:112' style='color:inherit'><b>112</b></a> पर कॉल करें। / In danger? Call 112 now.", 'In danger? Call <a href="tel:112" style="color:inherit"><b>112</b></a> now. The people who run the app read this. The driver is not told.') });
      if (r) try { await TT.rides.report(ride.id, r.why, r.note); u.toast(hi("शिकायत मिल गई। / We got your report.", "Thank you. We got your report."), 7000); } catch (e) { u.fail(e); }
    };
    u.stars = (box, fn) => { box.innerHTML = [1, 2, 3, 4, 5].map((n) => `<button data-n="${n}" aria-label="${n} ${hi("सितारे / stars", n === 1 ? "star" : "stars")}">${I.star}</button>`).join(""); box.onclick = (e) => { const b = e.target.closest("[data-n]"); if (!b) return; for (const x of box.children) x.classList.toggle("on", +x.dataset.n <= +b.dataset.n); fn(+b.dataset.n); }; };

    // --- Markers: drawn again on every frame, gliding from one position to the next ---
    const marks = new Map(), box = $(".tt-marks");
    u.mark = (id, o) => {
      let m = marks.get(id);
      if (!o) { if (m) { m.n.remove(); marks.delete(id); } return; }
      if (!m) { m = { n: el(`<div class="tt-mk"><i>${o.kind === "tuk" ? I.tuk : o.kind === "pin" ? I.pin : ""}</i><em></em></div>`), to: [o.x, o.z], from: [o.x, o.z], t0: 0, ms: 1 }; box.append(m.n); marks.set(id, m); }
      const now = performance.now();
      if (o.x !== m.to[0] || o.z !== m.to[1]) { const at = where(m, now); m.from = Math.hypot(at[0] - o.x, at[1] - o.z) > 400 ? [o.x, o.z] : at; m.to = [o.x, o.z]; m.t0 = now; m.ms = o.ms || 1; }
      m.heading = o.heading; m.n.className = `tt-mk ${o.kind} ${o.cls || ""}`; const tag = (o.lead ? `<b>${o.lead}</b>` : "") + (o.tag ? `<span>${esc(o.tag)}</span>` : ""); if (m.tag !== tag) { m.tag = tag; m.n.lastChild.innerHTML = tag; m.half = m.n.lastChild.offsetWidth / 2; }
    };
    u.unmark = (...keep) => { for (const id of [...marks.keys()]) if (!keep.some((k) => id.startsWith(k))) u.mark(id, null); };
    const where = (m, now) => { const k = Math.min(1, (now - m.t0) / m.ms); return [m.from[0] + (m.to[0] - m.from[0]) * k, m.from[1] + (m.to[1] - m.from[1]) * k]; };
    (function frame() {
      const now = performance.now();
      for (const m of marks.values()) { const p = map.project(...where(m, now)); m.n.style.display = p ? "" : "none"; if (!p) continue; m.n.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`; const h = m.half ? Math.min(m.half + 6, innerWidth / 2) : 0; m.n.lastChild.style.left = (Math.max(h, Math.min(innerWidth - h, p[0])) - p[0]).toFixed(1) + "px"; if (m.n.classList.contains("tuk")) m.n.firstChild.style.rotate = (m.heading || 0) + "deg"; }
      requestAnimationFrame(frame);
    })();
    // A pin that stands still in the middle while the map is moved under it.
    u.middlePin = (on, green) => { mid.hidden = !on; if (on) mid.dataset.on = 1; else delete mid.dataset.on; mid.style.setProperty("--pin", green ? "#0c6b43" : "#c4122f"); layout(); };

    // --- Places and distances ---
    u.xz = (p) => geo.toXZ(p.lat, p.lng);
    u.place = (x, z, label, snap) => { const r = snap && geo.nearestRoad(x, z, 300, true), [lat, lng] = geo.toLL(r ? r.x : x, r ? r.z : z); return { lat: +lat.toFixed(6), lng: +lng.toFixed(6), name: String(label || geo.placeName(x, z)).slice(0, 60) }; };
    const far = new Map();
    u.road = (a, b) => { const k = b.lat + "," + b.lng; if (!far.has(k)) { if (far.size > 6) far.clear(); far.set(k, geo.distancesFrom(...u.xz(b))); } return far.get(k)(...u.xz(a)); };

    // --- The phone's position. The app asks in its own words first; after a "no" the phone does not ask again, so the steps are shown. ---
    const state = async () => { if (TT.fakeGps) return TT.fakeGps.state(); try { return (await navigator.permissions.query({ name: "geolocation" })).state; } catch { return ""; } };
    u.gpsState = state; u.gps = gps;
    const APP = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    const STEPS = () => (IOS ? [["iPhone की Settings खोलें", "Open the iPhone Settings"], ["Privacy & Security, फिर Location Services", "Privacy & Security, then Location Services"], ["Safari Websites: While Using the App", "Safari Websites: choose While Using the App"]]
      : APP ? [["ऐप का आइकन दबाकर रखें", "Press and hold the app's icon on your home screen"], ["App info (ⓘ), फिर Permissions", "Tap App info (ⓘ), then Permissions"], ["Location: Allow only while using the app", "Location: choose Allow only while using the app"]]
        : [["वेब पते के बाईं ओर का निशान दबाएँ", "Tap the icon left of the web address"], ["Permissions दबाएँ", "Tap Permissions"], ["Location चालू करें", "Switch Location on"]]).map(([h, e]) => `<li><span>${hi(h + " / " + e, e)}</span></li>`).join("");
    u.askGps = async () => {
      const s = await state(); if (s !== "prompt" || TT.kept.get("geo-asked")) return true;
      const v = await u.card(hi("अपनी जगह दिखाएँ<small>Show your position</small>", "Start from where you stand"), `<p>${hi("ड्यूटी के समय ही आपकी जगह दिखती है। फ़ोन पूछे तो Allow दबाएँ।<br>Your position is used only on duty. When the phone asks, tap Allow.", "The app needs your position only while this page is open. Your phone asks next: tap Allow.")}</p>`, [["y", hi("ठीक है <small>Continue</small>", "Use my position")], ["", hi("अभी नहीं / Not now", "Choose my place instead"), "link"]], { art: PIN_ART });
      if (v) TT.kept.set("geo-asked", 1); return !!v;
    };
    // The phone said no. Resolves to true when it is worth trying again.
    u.gpsOff = async () => {
      const no = (await state()) !== "granted" && (await state()) !== "prompt";
      const v = await u.card(no ? hi("लोकेशन की इजाज़त नहीं है<small>No permission for your position</small>", "No permission for your position") : hi("फ़ोन की लोकेशन बंद है<small>Location is off on this phone</small>", "Location is off on this phone"), no ? `<p>${hi("यहाँ चालू करें: / Allow it here:", "You said no to it once, so the phone does not ask again. Allow it here:")}</p><ol>${STEPS()}</ol>` : `<p>${hi("स्क्रीन के ऊपर से नीचे खींचें, Location दबाएँ, फिर यहाँ लौटें।<br>Swipe down from the top, tap Location, come back.", "Swipe down from the top of the screen, tap Location, then come back.")}</p>`, [["y", hi("चालू कर दिया <small>I have allowed it</small>", "I have allowed it")], ["", hi("अभी नहीं / Not now", "Choose my place instead"), "link"]], { art: PIN_ART });
      return !!v;
    };
    // One position, for a student. Network (quick, rough) and GPS (slow indoors, exact) together: a good one is used at once, after 4 s a fair one will do.
    const once = () => new Promise((res, rej) => {
      const G = gps(); if (!G) { rej({ say: "This phone gives no position. Choose your place instead." }); return; }
      let best = null, over = false, w = null; const from = Date.now();
      const end = (err) => { if (over || (!best && !err)) return; over = true; clearTimeout(t1); clearTimeout(t2); if (w != null) G.clearWatch(w); if (!best) { rej(err); return; } const { latitude: lat, longitude: lng, accuracy: acc } = best.coords; if (geo.outside(lat, lng, acc)) { rej({ out: true, say: "You are outside Pantnagar. Choose where on the campus the ride starts." }); return; } if (!geo.inside(lat, lng)) { rej({ say: "Your phone does not know exactly where you are. Choose your place instead." }); return; } const [x, z] = geo.toXZ(lat, lng); res({ x, z, acc }); };
      const t1 = setTimeout(() => { if (best && best.coords.accuracy <= 150) end(); }, 4000), t2 = setTimeout(() => end({ say: "Your phone could not find its position. Choose your place instead." }), 12000);
      const got = (p) => { if (over) return; if (!best || p.coords.accuracy <= best.coords.accuracy) best = p; const a = best.coords.accuracy; if (a <= 50 || (a <= 150 && Date.now() - from > 4000)) end(); }, bad = (e) => { if (e.code === 1 || e.code === 2) { if (e.code === 1) best = null; end({ no: true, say: "Your position is still off. Choose your place instead." }); } };
      w = G.watchPosition(got, bad, { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 });
      if (over) G.clearWatch(w); else G.getCurrentPosition(got, () => {}, { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 });
    });
    // Rejects without `.say` when the person chose not to.
    u.locate = async (quiet) => {
      if (!quiet && !(await u.askGps())) throw {};
      for (let i = 0; ; i++) try { return await once(); } catch (e) { if (quiet || !e.no || i > 1) throw e; if (!(await u.gpsOff())) throw {}; }
    };

    $("[data-past]").onclick = $("[data-pill]").onclick = () => role && role.past();
    $("[data-back]").onclick = (e) => { if (role && role.back && role.back()) e.preventDefault(); };
    map.onRest(() => { if (role && role.rest) role.rest(); });
    $(".tt-aim").onclick = () => { TT.sound.wake(); if (role) role.aim(); };
    addEventListener("online", () => role && role.net && role.net()); addEventListener("offline", () => role && role.net && role.net());
    document.addEventListener("visibilitychange", () => { if (role && role.seen) role.seen(!document.hidden); });
    setInterval(() => { if (role) role.tick(); }, 1000);
    u.wait = () => u.draw("wait", `<h2>${hi("एक मिनट…<small>One moment…</small>", "One moment…")}</h2><div class="tt-look"><i></i></div>`);

    return {
      map, u,
      open(who, opt = {}) {
        if (role && who === name && !opt.auto) return;
        while (open.length) closeTop();
        if (role) role.stop();
        name = who; root.dataset.role = who; root.lang = who === "driver" ? "hi" : "en"; key = null; u.unmark(); map.setRoute(null); u.net(""); u.middlePin(false);
        TT.kept.set("role", who);
        const d = who === "driver"; $("[data-past]").hidden = d; $("[data-pill]").hidden = $("[data-gap2]").hidden = !d; $("[data-pill]").textContent = "आज / Today"; $("[data-back]").style.visibility = d && TT.onlyDrives() ? "hidden" : ""; u.strip(""); u.round("");
        history.replaceState(history.state, "", "#" + who);
        map.focus({ x: -330, z: -250, dist: 2300 });
        role = TT.rides ? (who === "driver" ? TT.driverRide : TT.studentRide)(u, opt) : null;
        if (!role) u.draw("none", `<h2>${hi("बुकिंग जल्द शुरू होगी<small>Ride booking opens soon</small>", "Ride booking opens soon")}</h2>`);
      },
      get role() { return role; },
    };
  };
})();
