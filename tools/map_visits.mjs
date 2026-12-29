// Microsoft Clarity (visit statistics and recordings) on the published page with the 3D map, and nowhere else: people write private
// messages and give student details in /app/ and share where they are in /tuktuk/. Nothing is loaded from Microsoft and no cookie is
// set before somebody taps "Allow". The answer stays in this browser; the privacy policy has a button to take it back.
// It is added when the site is built, so the downloadable GBPUAT-Campus-3D.html still makes no network calls.
export const CLARITY_ID = "1001trtb3o0", HOSTS = ["pantnagar-io.github.io", "teerthasrirathod.github.io"];
export const VISITS = `<div id="visits" role="dialog" aria-labelledby="visits-t" hidden>
  <p id="visits-t"><b>May we record your visit to this map?</b> Clicks and movements on this page go to Microsoft Clarity, so that we can improve the map. It uses cookies. Only if you are 18 or older. <a href="privacy.html#visits">More</a></p>
  <p lang="hi">क्या हम इस मैप पर आपकी विज़िट रिकॉर्ड करें? सिर्फ़ 18 साल या ज़्यादा उम्र वालों के लिए।</p>
  <div><button type="button" data-v="no">No, thanks / नहीं</button><button type="button" data-v="yes">Allow / हां</button></div>
</div>
<style>#visits { position: fixed; z-index: 2147483000; left: 12px; right: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); max-width: 460px; margin: 0 auto; padding: 16px 18px; border-radius: 20px; background: #fff; color: #111113; box-shadow: 0 10px 40px #0007; font: 15px/1.4 system-ui, sans-serif; } #visits[hidden] { display: none; } #visits p { margin: 0 0 8px; } #visits a { color: #8f2c12; } #visits div { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 12px; } #visits button { min-height: 48px; padding: 0 10px; border: 0; border-radius: 14px; background: #e4e4ea; color: #111113; font: 600 15px system-ui, sans-serif; cursor: pointer; } #visits button:focus-visible { outline: 3px solid #8f2c12; outline-offset: 2px; }</style>
<script>(() => {
  if (!${JSON.stringify(HOSTS)}.includes(location.hostname) || navigator.globalPrivacyControl) return;
  const KEY = "map-visits", box = document.getElementById("visits");
  let said = ""; try { said = localStorage.getItem(KEY) || ""; } catch { return; }   // an answer that cannot be kept is not asked for
  const start = () => {
    document.documentElement.setAttribute("data-clarity-mask", "true");
    window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
    window.clarity("consentv2", { ad_Storage: "denied", analytics_Storage: "granted" });
    const s = document.createElement("script"); s.async = true; s.src = "https://www.clarity.ms/tag/${CLARITY_ID}"; document.head.append(s);
  };
  if (said === "yes") start(); else if (said !== "no") box.hidden = false;
  box.onclick = (e) => { const v = e.target.dataset && e.target.dataset.v; if (!v) return; try { localStorage.setItem(KEY, v); } catch { /* asked again next time */ } box.hidden = true; if (v === "yes") start(); };
})();</script>
`;
export function withVisits(html) {
  const at = html.lastIndexOf("</body>"); if (at < 0) throw new Error("The 3D page has no </body>: cannot add the question about visits");
  return html.slice(0, at) + VISITS + html.slice(at);
}
