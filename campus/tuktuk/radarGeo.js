/* Tuk-tuk rides: geography. Works on window.CAMPUS (or the light copy of it) and has no DOM code, so
   tools/tuktuk.test.mjs can run it in Node. Coordinates: metres from the twin's origin, x east, z south. */
(() => {
  "use strict";
  const TT = (window.TukTuk = window.TukTuk || {});

  // Landmark kinds worth offering as a pickup point or a destination.
  const PLACE_BUILDINGS = new Set(["hostel", "academic", "admin", "school", "religious", "health"]);
  const PLACE_AREAS = /^(amenity:(marketplace|hospital|school|college|research_institute)|leisure:(stadium|park)|aeroway:aerodrome)$/;
  const PLACE_POIS = new Set(["town", "post_office", "police", "fuel", "library", "airport", "auditorium", "train_station", "stadium_arena", "hostel", "lodging", "campus_building", "bank", "hindu_place_of_worship"]);
  // The one-tap destinations. `find` is matched against landmark names in the campus data.
  const POPULAR = [
    ["Chotti Market", /chotti market/i], ["CBSH", /^college of basic sciences/i], ["College of Technology", /^college of technology$/i],
    ["Tagore Bhawan", /^tagore bhawan/i], ["Library", /university library/i], ["Stadium", /stevenson/i],
    ["Hospital", /university hospital/i], ["Nagla", /^nagla/i],
  ];
  // Roads an electric tuk-tuk can use; tracks and footpaths are left out.
  const NO_TUKTUK = new Set(["track", "path", "footway", "construction", "steps", "cycleway"]);

  TT.createGeo = (D) => {
    const LAT0 = D.meta.origin.lat, LON0 = D.meta.origin.lon;
    // Same constants as campus.js: using 111320 for latitude as well would push markers up to 30 m off the roads.
    const M_LAT = 110540, M_LON = 111320 * Math.cos((LAT0 * Math.PI) / 180);
    const toXZ = (lat, lng) => [(lng - LON0) * M_LON, -(lat - LAT0) * M_LAT];
    const toLL = (x, z) => [LAT0 - z / M_LAT, LON0 + x / M_LON];
    const [W, S, E, N] = D.meta.bbox;
    const inside = (lat, lng) => lat >= S && lat <= N && lng >= W && lng <= E;
    // Surely outside: a position that is only exact to `acc` metres must be further away than that.
    const outside = (lat, lng, acc = 0) => { const a = (acc || 0) / M_LAT, b = (acc || 0) / M_LON; return lat < S - a || lat > N + a || lng < W - b || lng > E + b; };

    // --- Road graph (copied, so a plan being drawn in "Try an idea" never changes it) ---
    const GN = D.graph.nodes.slice(), GE = D.graph.edges.slice(), roads = D.roads.slice();
    const n = GN.length / 2, adj = Array.from({ length: n }, () => []);
    const len = new Float64Array(GE.length), drivable = new Uint8Array(GE.length);
    const grid = new Map(), CELL = 60;
    GE.forEach(([a, b, r], k) => {
      const ax = GN[a * 2], az = GN[a * 2 + 1], bx = GN[b * 2], bz = GN[b * 2 + 1];
      len[k] = Math.hypot(bx - ax, bz - az);
      drivable[k] = roads[r] && !NO_TUKTUK.has(roads[r].c) ? 1 : 0;
      adj[a].push(k); adj[b].push(k);
      for (let i = Math.floor(Math.min(ax, bx) / CELL); i <= Math.floor(Math.max(ax, bx) / CELL); i++)
        for (let j = Math.floor(Math.min(az, bz) / CELL); j <= Math.floor(Math.max(az, bz) / CELL); j++) {
          const key = i + "," + j;
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key).push(k);
        }
    });
    // Nearest point on a road: { k edge, t 0..1 along it, d metres away, x, z }
    function nearestRoad(x, z, maxD = 120, onlyDrivable = false) {
      let best = null;
      const r = Math.ceil(maxD / CELL), ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
      for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) for (const k of grid.get(i + "," + j) || []) {
        if (onlyDrivable && !drivable[k]) continue;
        const [a, b] = GE[k], ax = GN[a * 2], az = GN[a * 2 + 1], dx = GN[b * 2] - ax, dz = GN[b * 2 + 1] - az, l2 = dx * dx + dz * dz;
        const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
        const px = ax + t * dx, pz = az + t * dz, d = Math.hypot(x - px, z - pz);
        if (d <= maxD && (!best || d < best.d)) best = { k, t, d, x: px, z: pz };
      }
      return best;
    }
    // Road distances from one point to everywhere (Dijkstra, once per student position).
    function distancesFrom(x, z) {
      const at = nearestRoad(x, z, 300);
      const dist = new Float64Array(n).fill(Infinity);
      if (at) {
        const heap = [], push = (d, v) => { let i = heap.push([d, v]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
        const pop = () => {
          const top = heap[0], end = heap.pop();
          if (heap.length) { heap[0] = end; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } }
          return top;
        };
        const seed = (v, d) => { if (d < dist[v]) { dist[v] = d; push(d, v); } };
        seed(GE[at.k][0], at.d + at.t * len[at.k]); seed(GE[at.k][1], at.d + (1 - at.t) * len[at.k]);
        while (heap.length) {
          const [d, v] = pop();
          if (d > dist[v]) continue;
          for (const k of adj[v]) seed(GE[k][0] === v ? GE[k][1] : GE[k][0], d + len[k]);
        }
      }
      return (px, pz) => {
        const straight = Math.hypot(px - x, pz - z), p = at && nearestRoad(px, pz, 80);
        if (!p) return straight * 1.3;
        if (p.k === at.k) return Math.max(straight, Math.abs(p.t - at.t) * len[p.k]);
        const d = p.d + Math.min(dist[GE[p.k][0]] + p.t * len[p.k], dist[GE[p.k][1]] + (1 - p.t) * len[p.k]);
        return Number.isFinite(d) ? Math.max(d, straight) : straight * 1.3;
      };
    }

    // The way a tuk-tuk takes between two points, as [x, z, x, z, ...] with its length; a straight line, marked as a guess, where no road joins them.
    function route(x0, z0, x1, z1) {
      const A = nearestRoad(x0, z0, 400, true), B = nearestRoad(x1, z1, 400, true), straight = { p: [x0, z0, x1, z1], m: Math.hypot(x1 - x0, z1 - z0), guess: true };
      if (!A || !B) return straight;
      if (A.k === B.k) return { p: [A.x, A.z, B.x, B.z], m: Math.abs(A.t - B.t) * len[A.k] };
      const dist = new Map(), from = new Map(), done = new Set(), heap = [], left = (v) => Math.hypot(GN[v * 2] - B.x, GN[v * 2 + 1] - B.z);
      const push = (e) => { let i = heap.push(e) - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
      const pop = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; for (let i = 0; ;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } } return top; };
      const seed = (v, d, u) => { if (!(d >= dist.get(v))) { dist.set(v, d); from.set(v, u); push([d + left(v), v]); } };
      seed(GE[A.k][0], A.t * len[A.k], -1); seed(GE[A.k][1], (1 - A.t) * len[A.k], -1);
      const [e0, e1] = GE[B.k], end = [[e0, B.t * len[B.k]], [e1, (1 - B.t) * len[B.k]]];
      while (heap.length && !(done.has(e0) && done.has(e1))) { const v = pop()[1]; if (done.has(v)) continue; done.add(v); for (const k of adj[v]) if (drivable[k]) seed(GE[k][0] === v ? GE[k][1] : GE[k][0], dist.get(v) + len[k], v); }
      const last = end.filter(([v]) => dist.has(v)).sort((a, b) => dist.get(a[0]) + a[1] - dist.get(b[0]) - b[1])[0];
      if (!last) return straight;
      const back = []; for (let v = last[0]; v !== -1; v = from.get(v)) back.push(v);
      return { p: [A.x, A.z, ...back.reverse().flatMap((v) => [GN[v * 2], GN[v * 2 + 1]]), B.x, B.z], m: dist.get(last[0]) + last[1] };
    }

    // --- Landmarks ---
    const places = [];
    {
      // "University Library, Pantnagar" and "Pantnagar University Library" are one place; so are "... Hostel" and "... Bhawan".
      const norm = (s) => s.toLowerCase().replace(/bhavan|hostel/g, "bhawan").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter((w) => w !== "pantnagar").sort().join(" ") || "pantnagar";
      const seen = new Map();
      const add = (name, x, z, kind, within = 1200) => {
        name = String(name).replace(/\s+/g, " ").replace(/\bbhawan\b/, "Bhawan").replace(/stadium GBPUAT/i, "Stadium").replace(/stadium$/, "Stadium").trim();
        const key = norm(name);
        if (key.length < 3 || name.length > 60 || /old college|insurance/i.test(name) || (seen.get(key) || []).some((p) => Math.hypot(p.x - x, p.z - z) < within)) return;
        const p = { name, x, z, kind };
        places.push(p);
        seen.set(key, [...(seen.get(key) || []), p]);
      };
      const mid = (f) => { let x = 0, z = 0; for (let i = 0; i < f.length; i += 2) { x += f[i]; z += f[i + 1]; } return [x / (f.length / 2), z / (f.length / 2)]; };
      for (const b of D.buildings) if (b.n && PLACE_BUILDINGS.has(b.t)) add(b.n, ...mid(b.r[0]), b.t);
      for (const a of D.areas) if (a.n && PLACE_AREAS.test(a.k)) add(a.n, ...mid(a.r[0]), "area");
      // Several directory listings were geocoded to one default point; a spot shared by three or more is not a real location.
      const spots = new Map();
      for (const p of D.pois) { const k = Math.round(p.x) + "," + Math.round(p.z); spots.set(k, (spots.get(k) || 0) + 1); }
      for (const p of D.pois) if (PLACE_POIS.has(p.k) && spots.get(Math.round(p.x) + "," + Math.round(p.z)) < 3) add(p.n, p.x, p.z, p.k, Infinity); // the mapped building or area wins
      places.sort((a, b) => a.name.localeCompare(b.name));
    }
    const popular = POPULAR.map(([label, re]) => { const p = places.find((q) => re.test(q.name)); return p && { ...p, label }; }).filter(Boolean);
    function placeName(x, z) {
      let best = null;
      for (const p of places) { const d = Math.hypot(p.x - x, p.z - z); if (d < 260 && (!best || d < best.d)) best = { d, p }; }
      if (best) return best.p.name;
      const r = nearestRoad(x, z, 120), name = r && roads[GE[r.k][2]].n;
      return name || "Campus road";
    }
    const headingOf = (x0, z0, x1, z1) => ((Math.atan2(x1 - x0, -(z1 - z0)) * 180) / Math.PI + 360) % 360;
    return { D, GN, GE, len, adj, roads, drivable, toXZ, toLL, inside, outside, nearestRoad, distancesFrom, places, popular, placeName, route, headingOf };
  };

  // Minutes to arrive, from road distance. Tuk-tuks here do 10 to 28 km/h; a parked one is assumed to do 15.
  TT.etaMin = (d, speed) => Math.max(1, Math.round(d / (speed < 0.8 ? 4.2 : Math.max(2.8, Math.min(7.8, speed))) / 60));
})();
