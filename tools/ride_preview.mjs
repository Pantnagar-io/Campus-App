// Tries the tuk-tuk rides without a server: made-up people, and a student's and a driver's phone side by side.
// Usage: node tools/ride_preview.mjs [port]   then open http://localhost:8123/site/preview/
// It writes site/preview/, which the published site never has: tools/make_site.mjs empties site/ first.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildApp } from "./app_site.mjs";
import { buildTukTuk } from "./tuktuk_site.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), port = Number(process.argv[2]) || 8123, out = path.join(root, "site/preview");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8"), script = (s) => "<script>\n" + s.replaceAll("</script", "<\\/script") + "\n</script>";
// No request of the preview reaches the real project.
process.env.VITE_SUPABASE_URL = `http://localhost:${port}/no-server`; process.env.VITE_SUPABASE_ANON_KEY = "preview";
fs.rmSync(out, { recursive: true, force: true });
buildTukTuk(root, path.join(out, "tuktuk")); buildApp(root, path.join(out, "app"));
for (const f of ["privacy.html", "terms.html", "delete-account.html"]) fs.copyFileSync(path.join(root, "campus/legal", f), path.join(out, f));
const add = (file, mark, html) => { const s = fs.readFileSync(file, "utf8"); if (s.split(mark).length !== 2) throw new Error("Not as expected: " + mark); fs.writeFileSync(file, s.replace(mark, () => html + mark)); };
add(path.join(out, "tuktuk/index.html"), '<script src="campus-core.js', script(read("campus/tuktuk/rideFake.js")));
// The owner's page needs somebody logged in who may see it.
const uid = "00000000-0000-4000-8000-000000000001", owner = `localStorage.setItem("pantnagar-app:v1:session", JSON.stringify({ access: "x", refresh: "x", until: 4e12, uid: "${uid}", email: "" })); localStorage.setItem("pantnagar-app:v1:profile", JSON.stringify({ id: "${uid}", name: "Preview Owner", ready: true, admin: true, seen_as: "private" }));`;
fs.writeFileSync(path.join(out, "app/owner.html"), fs.readFileSync(path.join(out, "app/index.html"), "utf8").replace("<head>", () => "<head>" + script(owner) + script(read("campus/tuktuk/rideFake.js"))));

const CASES = [["Student and driver, a whole ride", "", ""], ["Student alone, made-up drivers", "alone", null], ["Driver alone, made-up student (start code 1111)", null, "alone"], ["Nobody is free", "nobody", null], ["Every driver refuses", "refuse", null], ["The driver cancels", "cancels", null], ["The student cancels", null, "cancels"], ["The driver's internet stops for 20 seconds", "", "lost"], ["The student's internet stops for 20 seconds", "lost", ""], ["No permission for the position", "&gps=no", "&gps=no"], ["Location switched off on the phone", "&gps=off", "&gps=off"], ["Position not exact", "&gps=rough", "&gps=rough"], ["The student is outside Pantnagar", "&gps=outside", ""], ["The driver is outside Pantnagar", "", "&gps=outside"], ["Not logged in", "out", "out"], ["Blocked student", "blocked", null], ["Booking is not open yet", "closed", "closed"], ["An older account: 18 or older?", "adult", null], ["New driver: 3 papers, then the owner approves", null, "new"], ["Driver from before: papers missing", null, "papers"], ["Driver stopped by the owner", null, "stopped"]];
const link = (role, c) => (c == null ? "" : `../preview/tuktuk/?fake&speed=4${c.startsWith("&") ? c : c ? "&case=" + c : ""}#${role}`);
fs.writeFileSync(path.join(out, "index.html"), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tuk-tuk rides, preview</title><style>:root{color-scheme:light dark}body{margin:0;font:16px/1.4 system-ui,sans-serif;display:flex;flex-wrap:wrap;gap:24px;justify-content:center;padding:20px}nav{max-width:330px}nav button,nav a{display:block;width:100%;box-sizing:border-box;min-height:44px;text-align:left;font:inherit;margin:6px 0;padding:8px 14px;border-radius:12px;border:1px solid #8888;background:none;color:inherit;text-decoration:none;cursor:pointer}nav [aria-pressed=true]{background:#ffc83d;color:#17152e}iframe{width:375px;height:812px;border:9px solid #17152e;border-radius:38px;background:#fff}h1{font-size:22px;margin:0}figure{margin:0}figcaption{text-align:center;font-weight:600;padding:6px}</style>
<nav><h1>Tuk-tuk rides, preview</h1><p>Made-up people, no server. Driver and student in one ride: tap the green button on the right first, then ask on the left.</p>${CASES.map(([t, s, d], i) => `<button data-s="${link("student", s)}" data-d="${link("driver", d)}" aria-pressed="${!i}">${t}</button>`).join("")}<a href="app/owner.html?fake#rides" target="_blank">The owner's page</a></nav><figure><iframe id="s" title="Student"></iframe><figcaption>Student</figcaption></figure><figure><iframe id="d" title="Driver"></iframe><figcaption>Driver</figcaption></figure>
<script>const go=(b)=>{const run=Date.now().toString(36);for(const x of document.querySelectorAll("nav button"))x.setAttribute("aria-pressed",x===b);for(const k of Object.keys(localStorage))if(/^tuktuk-/.test(k))localStorage.removeItem(k);for(const k of["s","d"]){const f=document.getElementById(k),u=b.dataset[k];f.parentNode.hidden=!u;const n=f.cloneNode();n.src=u?u.replace("?fake","?fake&run="+run):"about:blank";f.replaceWith(n)}};for(const b of document.querySelectorAll("nav button"))b.onclick=()=>go(b);go(document.querySelector("nav button"))</script></html>`);
process.argv[2] = String(port);
console.log(`Open http://localhost:${port}/site/preview/`);
if (!process.env.BUILD_ONLY) await import("./serve.mjs");
