// Builds site/ for GitHub Pages: the campus twin with the Sandbox as the home page and the
// whole-area twin under /area/. The `pages` workflow runs this on every push to main and
// publishes site/ to the gh-pages branch. Run `twin bundle` first when building locally.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildApp } from "./app_site.mjs";
import { withVisits } from "./map_visits.mjs";
import { buildTukTuk } from "./tuktuk_site.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const site = path.join(root, "site");
fs.rmSync(site, { recursive: true, force: true });
fs.mkdirSync(path.join(site, "area"), { recursive: true });
// The organisation's address is the one to share, so there the bare address opens the app. Links from the app to the 3D map carry a
// screen after the # and still open the map; at the first address nothing changes. The tags are what WhatsApp shows with the link.
const FRONT = "https://pantnagar-io.github.io/Campus-App/", DOOR = `<meta property="og:type" content="website">
  <meta property="og:title" content="Pantnagar Campus App">
  <meta property="og:description" content="Exam dates, tuk-tuks, a campus market, shops and your groups in one app. Free, made by students.">
  <meta property="og:url" content="${FRONT}">
  <meta property="og:image" content="${FRONT}app/og-poster.jpg">
  <script>if (location.hostname === "pantnagar-io.github.io" && location.hash.length < 2 && !document.referrer.includes("/app/")) location.replace("app/" + location.search);</script>
`;
const campus = fs.readFileSync(path.join(root, "GBPUAT-Campus-3D.html"), "utf8");
if (!campus.includes("<head>\n  <meta charset=\"utf-8\">\n")) throw new Error("The 3D page's head is not as expected");
fs.writeFileSync(path.join(site, "index.html"), withVisits(campus.replace("<head>\n  <meta charset=\"utf-8\">\n", (h) => h + "  " + DOOR)));
fs.copyFileSync(path.join(root, "GBPUAT-Pantnagar-Digital-Twin.html"), path.join(site, "area", "index.html"));
fs.writeFileSync(path.join(site, ".nojekyll"), "");
// the next-generation viewer (apps/web) goes under /next/ when it has been built (npm run build)
const next = path.join(root, "apps", "web", "dist");
if (fs.existsSync(path.join(next, "index.html"))) {
  fs.cpSync(next, path.join(site, "next"), { recursive: true });
  console.log("site/next/  the new viewer");
} else console.log("apps/web/dist not found: the new viewer is not included (run npm run build first)");
// tuk-tuk rides: the page, its map, QR stickers and the server settings under /tuktuk/
buildTukTuk(root, path.join(site, "tuktuk"));
// the Pantnagar Campus app under /app/
buildApp(root, path.join(site, "app"));
// Privacy policy, terms and how to delete an account (Google Play asks for its address): plain pages outside the app, so that Google and anyone else can read them without logging in.
for (const f of ["privacy.html", "terms.html", "delete-account.html"]) fs.copyFileSync(path.join(root, "campus/legal", f), path.join(site, f));
for (const f of ["index.html", "area/index.html"]) console.log(`site/${f}  ${(fs.statSync(path.join(site, f)).size / 1e6).toFixed(2)} MB`);
