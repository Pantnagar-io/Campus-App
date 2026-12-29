/* The barcode on a student card (Code 128): it holds the ID number. Read here, on the phone, from the photo; nothing is sent.
   Our own small reader, because iPhones have none built in. Without DOM code: it gets grey pixels and gives { text, dir }, where
   `dir` is the number of quarter turns, clockwise, that put the card upright. */
(() => {
  "use strict";
  const A = (window.CampusApp = window.CampusApp || {});
  const BARS = "212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232".match(/\d{6}/g).map((p) => [...p].map(Number)), STOP = [2, 3, 3, 1, 1, 1, 2];
  // How far six (or seven) measured widths are from a pattern, in modules. Bars print fatter or thinner than gaps, so edge to edge counts too.
  const off = (r, i, p, unit) => { let s = 0, e = 0; for (let k = 0; k < p.length; k++) { s += Math.abs(r[i + k] / unit - p[k]); if (k + 1 < p.length) e += Math.abs((r[i + k] + r[i + k + 1]) / unit - p[k] - p[k + 1]); } return s * 0.35 + e; };
  const sum = (r, i, n) => { let s = 0; for (let k = 0; k < n; k++) s += r[i + k]; return s; };
  const best = (r, i, from, to) => { const u = sum(r, i, 6) / 11; let b = -1, d = 2.6; for (let c = from; c < to; c++) { const x = off(r, i, BARS[c], u); if (x < d) { d = x; b = c; } } return b; };
  // `runs`: widths of dark and light, one after the other; `dark`: is the first one dark?
  A.code128 = (runs, dark) => {
    for (let i = dark ? 0 : 1; i + 19 < runs.length; i += 2) {
      const unit = sum(runs, i, 6) / 11; if (i && runs[i - 1] < unit * 4) continue; const start = best(runs, i, 103, 106); if (start < 0) continue;
      const codes = [start]; let j = i + 6, end = false;
      while (j + 6 < runs.length && codes.length < 24) {
        if (off(runs, j, STOP, sum(runs, j, 7) / 13) < 2.6 && Math.abs(sum(runs, j, 7) / 13 / unit - 1) < 0.4) { end = true; break; }
        const c = best(runs, j, 0, 103); if (c < 0) break; codes.push(c); j += 6;
      }
      if (!end || codes.length < 3) continue; const check = codes.pop(); if (codes.reduce((s, c, k) => s + c * (k || 1), 0) % 103 !== check) continue;
      let set = "ABC"[codes[0] - 103], out = "", shift = false;
      for (const c of codes.slice(1)) {
        if (set === "C") { if (c < 100) out += String(c).padStart(2, "0"); else if (c === 100) set = "B"; else if (c === 101) set = "A"; continue; }
        const now = shift ? (set === "A" ? "B" : "A") : set; shift = false;
        if (c < 96) out += now === "A" && c > 63 ? "" : String.fromCharCode(c + 32); else if (c === 98) shift = true; else if (c === 99) set = "C"; else if (c === 100 && set === "A") set = "B"; else if (c === 101 && set === "B") set = "A";
      }
      if (out) return out;
    }
    return "";
  };
  // Many thin lines across the picture, straight and slightly tilted. The light is judged around each point, so shadows do not matter.
  // It gives the word back after each line, so that the page stays alive while a photo without a barcode is searched.
  A.seekBarcode = function* (px, w, h) {
    const line = (at, n) => {
      const v = new Float32Array(n), s = new Float32Array(n + 1); for (let i = 0; i < n; i++) { v[i] = at(i); s[i + 1] = s[i] + v[i]; }
      const R = Math.max(14, Math.round(n / 28)), runs = []; let on = null, len = 0, first = false;
      for (let i = 0; i < n; i++) { const a = Math.max(0, i - R), b = Math.min(n, i + R + 1), d = v[i] < (s[b] - s[a]) / (b - a) * 0.88; if (d === on) len++; else { if (on === null) first = d; else runs.push(len); on = d; len = 1; } } runs.push(len);
      return [runs, first];
    };
    const LINES = 90, back = (runs, first) => [runs.slice().reverse(), runs.length % 2 ? first : !first];
    for (const tilt of [0, 0.06, -0.06, 0.13, -0.13]) for (const side of h > w ? [1, 0] : [0, 1]) {
      const n = side ? h : w, m = side ? w : h;
      for (let k = 1; k < LINES; k++) {
        // from the middle outwards
        const mid = LINES / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) / 1, c = mid / LINES * m, at = (i) => { const o = c + (i - n / 2) * tilt; let t = 0; for (let q = -1; q < 2; q++) { const y = Math.max(0, Math.min(m - 1, Math.round(o + q))); t += side ? px[i * w + y] : px[y * w + i]; } return t / 3; };
        if (mid <= 0 || mid >= LINES) continue; const [runs, first] = line(at, n); if (runs.length < 25) continue;
        yield; const a = A.code128(runs, first); if (a) return { text: a, dir: side ? 3 : 0 }; const z = A.code128(...back(runs, first)); if (z) return { text: z, dir: side ? 1 : 2 };
      }
    }
    return null;
  };
  A.findBarcode = (px, w, h) => { const s = A.seekBarcode(px, w, h); let r; do r = s.next(); while (!r.done); return r.value; };
  // Why nothing could be read: "blank" (a wall, a table, the dark), "blur" (no sharp edge anywhere), or "" (a clear picture of something).
  A.photoFault = (px, w, h) => {
    const at = (l, q) => l.sort((a, b) => a - b)[Math.floor((l.length - 1) * q)] || 0, B = Math.max(4, Math.round(Math.max(w, h) / 90)), cols = Math.floor(w / B), rows = Math.floor(h / B), grid = [], step = [], edge = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { let t = 0; for (let j = 0; j < B; j += 2) for (let i = 0; i < B; i += 2) t += px[(y * B + j) * w + x * B + i]; grid.push(t / Math.ceil(B / 2) ** 2); }
    for (let y = 1; y < rows; y++) for (let x = 1; x < cols; x++) step.push(Math.abs(grid[y * cols + x] - grid[y * cols + x - 1]), Math.abs(grid[y * cols + x] - grid[(y - 1) * cols + x]));
    if (at(step, 0.97) < 9) return "blank";
    for (let y = 1; y < h - 1; y += 3) for (let x = 1; x < w - 1; x += 3) { const i = y * w + x; edge.push(Math.abs(4 * px[i] - px[i - 1] - px[i + 1] - px[i - w] - px[i + w])); }
    return at(edge, 0.985) < 22 ? "blur" : "";
  };
})();
