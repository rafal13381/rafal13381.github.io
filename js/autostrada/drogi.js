// Autostrada — sieć dróg: graf generowany z ziarna mapy, ścieżki pasów, zapytania przestrzenne i geometria jezdni.
// Węzeł: { id, x, z, e: [id krawędzi], kind: "x" | "round", r: promień przycięcia, R0/R1: pierścień ronda }.
// Krawędź: { id, a, b, kind, half, path: polilinia osi (makePath), forced }.

const ROADS = {
    local:   { half: 5.4, off: [2.7] },
    street:  { half: 7, off: [LANE] },
    avenue:  { half: 9, off: [4.4] },
    highway: { half: 12.5, off: [3.2, 8.9] }
};
const RB = { R0: 7, R1: 16 };      // rondo: wyspa i zewnętrzna krawędź pierścienia
const HCELL = 24;                   // komórka siatki haszującej
let G = null;                       // { nodes, edges, rivers }

// ---------- polilinie ----------
function makePath(pts) {
    const n = pts.length, x = new Float64Array(n), z = new Float64Array(n), cum = new Float64Array(n);
    for (let i = 0; i < n; i++) {
        x[i] = pts[i][0]; z[i] = pts[i][1];
        if (i) cum[i] = cum[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]);
    }
    return { x, z, cum, n, len: cum[n - 1] };
}
const _pa = { x: 0, z: 0, tx: 0, tz: 1, i: 0 };
function pathAt(p, s, out, hint) { // punkt i styczna w odległości s wzdłuż polilinii
    out = out || _pa;
    s = clamp(s, 0, p.len);
    let i = hint != null ? clamp(hint, 0, p.n - 2) : 0;
    if (hint == null) { let lo = 0, hi = p.n - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (p.cum[m] <= s) lo = m; else hi = m - 1; } i = lo; }
    else { while (i < p.n - 2 && p.cum[i + 1] < s) i++; while (i > 0 && p.cum[i] > s) i--; }
    const segL = p.cum[i + 1] - p.cum[i] || 1e-6, t = clamp((s - p.cum[i]) / segL, 0, 1);
    const dx = p.x[i + 1] - p.x[i], dz = p.z[i + 1] - p.z[i];
    out.x = p.x[i] + dx * t; out.z = p.z[i] + dz * t; out.tx = dx / segL; out.tz = dz / segL; out.i = i;
    return out;
}
function offsetPts(p, off, s0, s1, step) { // punkty polilinii przesuniętej w prawo o off, między s0 i s1
    const out = [], o = {};
    const n = Math.max(1, Math.ceil((s1 - s0) / (step || 3)));
    for (let k = 0; k <= n; k++) {
        const s = s0 + (s1 - s0) * k / n;
        pathAt(p, s, o);
        // uśrednij styczną z sąsiedztwa, żeby przesunięcie na łuku było gładkie
        const a = pathAt(p, Math.max(0, s - 1.5), {}), b = pathAt(p, Math.min(p.len, s + 1.5), {});
        let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
        out.push([o.x - tz * off, o.z + tx * off]);
    }
    return out;
}
function reversePath(p) { const pts = []; for (let i = p.n - 1; i >= 0; i--) pts.push([p.x[i], p.z[i]]); return makePath(pts); }
function distToSeg(px, pz, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = l2 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0;
    return { d: Math.hypot(px - ax - dx * t, pz - az - dz * t), t };
}
function segCross(ax, az, bx, bz, cx, cz, dx, dz) {
    const d1x = bx - ax, d1z = bz - az, d2x = dx - cx, d2z = dz - cz, den = d1x * d2z - d1z * d2x;
    if (Math.abs(den) < 1e-9) return false;
    const t = ((cx - ax) * d2z - (cz - az) * d2x) / den, u = ((cx - ax) * d1z - (cz - az) * d1x) / den;
    return t > 0 && t < 1 && u > 0 && u < 1;
}

// ---------- generator grafu ----------
function genRoads(M) {
    const R = rng(M.seed * 7919 + 3), W = M.size;
    const nodes = [], cand = [];
    const node = (x, z, tag) => { const n = { id: nodes.length, x, z, e: [], tag: tag || "" }; nodes.push(n); return n; };
    const edge = (a, b, kind, shape, prio) => cand.push({ a: a.id, b: b.id, kind, shape: shape || { type: "bez", off: 0 }, prio: prio || 0 });
    const curve = (k) => ({ type: "bez", off: (R() - 0.5) * 2 * k });
    const rivers = [];

    const grid = (x0, z0, x1, z1, sp, jit, holes, skip) => { // rozrzucona siatka węzłów
        const nx = Math.round((x1 - x0) / sp), nz = Math.round((z1 - z0) / sp), g = [];
        for (let i = 0; i <= nx; i++) { g[i] = []; for (let j = 0; j <= nz; j++) {
            const x = x0 + (x1 - x0) * i / nx + (R() - 0.5) * 2 * jit * sp, z = z0 + (z1 - z0) * j / nz + (R() - 0.5) * 2 * jit * sp;
            g[i][j] = (R() < holes || (skip && skip(x, z))) ? null : node(x, z);
        } }
        return g;
    };
    const gridEdges = (g, kindOf, shapeOf, keep, diag) => {
        for (let i = 0; i < g.length; i++) for (let j = 0; j < g[i].length; j++) {
            const a = g[i][j]; if (!a) continue;
            [[1, 0], [0, 1]].forEach(([di, dj]) => {
                const b = g[i + di] && g[i + di][j + dj];
                if (b && R() < keep) edge(a, b, kindOf(i, j, di, dj), shapeOf());
            });
            if (diag && R() < diag) { const b = g[i + 1] && g[i + 1][j + 1], c = g[i + 1] && g[i][j + 1], d = g[i + 1] && g[i + 1][j];
                if (R() < 0.5) { if (b) edge(a, b, "local", shapeOf()); } else if (c && d) edge(c, d, "local", shapeOf()); }
        }
    };
    const knn = (list, k, maxD, kind, shapeOf) => {
        list.forEach((a) => {
            list.filter((b) => b !== a).map((b) => [b, Math.hypot(a.x - b.x, a.z - b.z)]).filter(([, d]) => d < maxD)
                .sort((p, q) => p[1] - q[1]).slice(0, k).forEach(([b]) => edge(a, b, kind, shapeOf()));
        });
    };
    const riverPts = (z0, amp, waves, tilt) => { const pts = []; for (let x = -80; x <= W + 80; x += 12) pts.push([x, z0 + Math.sin(x / W * Math.PI * waves + 0.7) * amp + (x - W / 2) * tilt]); return pts; };
    const nearRiver = (x, z, m) => rivers.some((r) => { for (let i = 0; i < r.pts.length - 1; i++) if (distToSeg(x, z, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]).d < r.half + m) return true; return false; });

    if (M.layout === "forest") {
        rivers.push({ pts: riverPts(W * 0.55, 110, 2.2, 0.12), half: 9 });
        const g = grid(90, 90, W - 90, W - 90, 150, 0.28, 0.1, (x, z) => nearRiver(x, z, 40));
        gridEdges(g, () => (R() < 0.35 ? "local" : "street"), () => (R() < 0.22 ? { type: "wave", A: 9 + R() * 8, n: 3 } : curve(0.24)), 0.85, 0.3);
        knn(nodes.slice(), 3, 260, "street", () => curve(0.12)); // przez rzekę — mosty
        g.flat().filter(Boolean).forEach((a) => { if (R() < 0.25) a.tag = "village"; });
    } else if (M.layout === "city") {
        const sp = 98, n = Math.round((W - 120) / sp);
        const g = grid(60, 60, W - 60, W - 60, sp, 0.09, 0);
        const mid = n >> 1;
        gridEdges(g, (i, j, di, dj) => ((dj && i === mid) || (di && j === mid) ? "avenue" : "street"), () => curve(0.05), 0.9, 0);
        for (let i = 0; i < n; i++) { const a = g[i][i], b = g[i + 1][i + 1]; if (a && b) edge(a, b, "avenue", { type: "line" }, 2); }
        for (let i = 0; i < n; i++) { [[i, mid, 1, 0], [mid, i, 0, 1]].forEach(([a0, b0, di, dj]) => { const a = g[a0][b0], b = g[a0 + di][b0 + dj]; if (a && b) edge(a, b, "avenue", { type: "line" }, 1); }); }
        g[mid][mid].tag = "round";
    } else if (M.layout === "desert") {
        const hw = [];
        for (let k = 0; k <= 7; k++) hw.push(node(60 + k * (W - 120) / 7, W * 0.5 + Math.sin(k * 0.95) * W * 0.2, "hw"));
        for (let k = 0; k < hw.length - 1; k++) edge(hw[k], hw[k + 1], "highway", curve(0.08), 3);
        const g = grid(100, 100, W - 100, W - 100, 230, 0.3, 0.4, (x, z) => hw.some((h) => Math.hypot(h.x - x, h.z - z) < 140) || Math.abs(z - (W * 0.5 + Math.sin((x - 60) / (W - 120) * 7 * 0.95) * W * 0.2)) < 70);
        const list = nodes.slice();
        knn(list, 4, 330, "street", () => curve(0.16));
        g.flat().filter(Boolean).forEach((a) => { if (R() < 0.3) a.tag = "village"; });
    } else if (M.layout === "winter") {
        const cx = W * 0.5, serp = [node(cx, 90, "s"), node(cx + 20, W * 0.36, "s"), node(cx - 15, W * 0.64, "s"), node(cx, W - 90, "s")];
        for (let k = 0; k < 3; k++) edge(serp[k], serp[k + 1], "street", { type: "wave", A: 30, n: 5 }, 3);
        const g = grid(90, 90, W - 90, W - 90, 175, 0.26, 0.2, (x, z) => Math.abs(x - cx) < 95);
        const list = nodes.slice();
        knn(list, 4, 300, "street", () => (R() < 0.3 ? { type: "wave", A: 8 + R() * 6, n: 3 } : curve(0.22)));
        g.flat().filter(Boolean).forEach((a) => { if (R() < 0.2) a.tag = "village"; });
    } else if (M.layout === "neon") {
        rivers.push({ pts: [], half: 7, canal: true });
        const sp = 86, x0 = 190, x1 = W - 190, nn = Math.round((x1 - x0) / sp);
        const zc = x0 + sp * (Math.floor(nn / 2) + 0.5); // kanał między dwoma rzędami ulic
        for (let x = -80; x <= W + 80; x += 12) rivers[0].pts.push([x, zc + Math.sin(x / 140) * 6]);
        const g = grid(x0, x0, x1, x1, sp, 0.05, 0);
        gridEdges(g, (i, j, di, dj) => ((dj && i === nn >> 1) || (di && j === 2) ? "avenue" : "street"), () => curve(0.03), 0.93, 0);
        // obwodnica: superelipsa wokół centrum
        const ring = [], K = 20, c = W / 2, rr = c - 75;
        const se = (t) => { const ct = Math.cos(t), st = Math.sin(t); return [c + rr * Math.sign(ct) * Math.pow(Math.abs(ct), 0.5), c + rr * Math.sign(st) * Math.pow(Math.abs(st), 0.5)]; };
        for (let k = 0; k < K; k++) { const [x, z] = se(k / K * Math.PI * 2); ring.push(node(x, z, "ring")); }
        for (let k = 0; k < K; k++) { const t = (k + 0.5) / K * Math.PI * 2, [mx, mz] = se(t); edge(ring[k], ring[(k + 1) % K], "highway", { type: "ctrl", cx: mx, cz: mz }, 3); }
        const border = g.flat().filter((a) => a && (Math.abs(a.x - c) > (x1 - x0) / 2 - 20 || Math.abs(a.z - c) > (x1 - x0) / 2 - 20));
        ring.forEach((r, k) => { if (k % 2) return; const b = border.reduce((p, q) => (Math.hypot(q.x - r.x, q.z - r.z) < Math.hypot(p.x - r.x, p.z - r.z) ? q : p)); edge(r, b, "street", curve(0.1)); });
        g[nn >> 1][nn >> 1].tag = "round";
    }
    return finalizeGraph(nodes, cand, rivers, R, W);
}

function shapePts(a, b, sh) {
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz), nx = -dz / len, nz = dx / len, pts = [];
    if (sh.type === "wave") {
        const n = Math.ceil(len / 3);
        for (let k = 0; k <= n; k++) { const t = k / n, o = sh.A * Math.sin(Math.PI * sh.n * t) * Math.min(1, Math.sin(Math.PI * t) * 3); pts.push([a.x + dx * t + nx * o, a.z + dz * t + nz * o]); }
        return pts;
    }
    const cx = sh.type === "ctrl" ? 2 * sh.cx - (a.x + b.x) / 2 : (a.x + b.x) / 2 + nx * (sh.off || 0) * len;
    const cz = sh.type === "ctrl" ? 2 * sh.cz - (a.z + b.z) / 2 : (a.z + b.z) / 2 + nz * (sh.off || 0) * len;
    const n = sh.type === "line" ? 1 : Math.max(2, Math.ceil(len / 4));
    for (let k = 0; k <= n; k++) { const t = k / n, u = 1 - t; pts.push([u * u * a.x + 2 * u * t * cx + t * t * b.x, u * u * a.z + 2 * u * t * cz + t * t * b.z]); }
    return pts;
}

function finalizeGraph(nodes, cand, rivers, R, W) {
    // 1) unikalne krawędzie, kolejność: wymuszone, drzewo rozpinające (Kruskal po długości), reszta
    const seen = new Set();
    cand = cand.filter((c) => { const k = Math.min(c.a, c.b) + "-" + Math.max(c.a, c.b); if (c.a === c.b || seen.has(k)) return false; seen.add(k); return true; });
    cand.forEach((c) => { c.len = Math.hypot(nodes[c.a].x - nodes[c.b].x, nodes[c.a].z - nodes[c.b].z); });
    const uf = nodes.map((n, i) => i), find = (i) => (uf[i] === i ? i : (uf[i] = find(uf[i])));
    cand.sort((p, q) => q.prio - p.prio || p.len - q.len).forEach((c) => {
        const ra = find(c.a), rb = find(c.b);
        if (ra !== rb) { uf[ra] = rb; c.tree = true; }
    });
    cand.sort((p, q) => q.prio - p.prio || (q.tree ? 1 : 0) - (p.tree ? 1 : 0) || R() - 0.5);

    // 2) akceptacja bez przecięć (siatka haszująca odcinków)
    const SC = 40, segGrid = new Map(), accepted = [];
    const cellsOf = (ax, az, bx, bz, f) => {
        for (let i = Math.floor(Math.min(ax, bx) / SC); i <= Math.floor(Math.max(ax, bx) / SC); i++)
            for (let j = Math.floor(Math.min(az, bz) / SC); j <= Math.floor(Math.max(az, bz) / SC); j++) f(i * 10007 + j);
    };
    const near = (p, n, m) => Math.hypot(p[0] - n.x, p[1] - n.z) < m;
    const riverCross = (pts) => { // liczba przecięć z rzekami i kąt
        let cnt = 0, bad = false;
        rivers.forEach((r) => {
            for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < r.pts.length - 1; k++) {
                const [ax, az] = pts[i], [bx, bz] = pts[i + 1], [cx, cz] = r.pts[k], [dx, dz] = r.pts[k + 1];
                if (segCross(ax, az, bx, bz, cx, cz, dx, dz)) {
                    cnt++;
                    const u1 = Math.hypot(bx - ax, bz - az), u2 = Math.hypot(dx - cx, dz - cz);
                    if (Math.abs(((bx - ax) * (dx - cx) + (bz - az) * (dz - cz)) / (u1 * u2)) > 0.72) bad = true; // przecięcie pod ostrym kątem
                }
            }
        });
        return cnt > 1 || bad;
    };
    const inc = new Map(); // węzeł → zaakceptowane krawędzie
    const endDir = (pts, atStart) => { const k = Math.min(pts.length - 1, 3); const [x0, z0] = atStart ? pts[0] : pts[pts.length - 1], [x1, z1] = atStart ? pts[k] : pts[pts.length - 1 - k]; return Math.atan2(z1 - z0, x1 - x0); };
    const sharpAt = (nid, pts, atStart) => (inc.get(nid) || []).some((o) => Math.abs(wrapAngle(endDir(pts, atStart) - endDir(o.pts, o.a === nid))) < 36 * Math.PI / 180);
    const conflicts = (c, pts) => {
        const A = nodes[c.a], B = nodes[c.b];
        if (sharpAt(c.a, pts, true) || sharpAt(c.b, pts, false)) return true;
        if (riverCross(pts)) return true;
        for (let i = 0; i < pts.length - 1; i++) {
            const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
            let hit = false;
            cellsOf(ax, az, bx, bz, (key) => {
                if (hit) return;
                (segGrid.get(key) || []).forEach((s) => {
                    if (hit) return;
                    const shared = s.c.a === c.a || s.c.a === c.b || s.c.b === c.a || s.c.b === c.b;
                    if (shared) { const nd = [A, B].find((n) => n.id === s.c.a || n.id === s.c.b); if (near(pts[i], nd, 14) || near(pts[i + 1], nd, 14)) return; }
                    if (segCross(ax, az, bx, bz, s.ax, s.az, s.bx, s.bz)) hit = true;
                });
            });
            if (hit) return true;
        }
        // droga nie może przechodzić przez obcy węzeł
        for (const n of nodes) { if (n === A || n === B) continue;
            if (Math.abs(n.x - (A.x + B.x) / 2) > c.len || Math.abs(n.z - (A.z + B.z) / 2) > c.len) continue;
            for (let i = 0; i < pts.length - 1; i++) if (distToSeg(n.x, n.z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]).d < 22) return true; }
        return false;
    };
    const accept = (c, pts) => {
        c.pts = pts; accepted.push(c);
        [c.a, c.b].forEach((id) => { if (!inc.has(id)) inc.set(id, []); inc.get(id).push(c); });
        for (let i = 0; i < pts.length - 1; i++) { const s = { c, ax: pts[i][0], az: pts[i][1], bx: pts[i + 1][0], bz: pts[i + 1][1] }; cellsOf(s.ax, s.az, s.bx, s.bz, (k) => { if (!segGrid.has(k)) segGrid.set(k, []); segGrid.get(k).push(s); }); }
    };
    cand.forEach((c) => {
        const A = nodes[c.a], B = nodes[c.b];
        let pts = shapePts(A, B, c.shape);
        if (!conflicts(c, pts)) return accept(c, pts);
        if (c.shape.type !== "line") { pts = shapePts(A, B, { type: "line" }); if (!conflicts(c, pts)) { c.shape = { type: "line" }; return accept(c, pts); } }
    });

    // 3) minimalny kąt 35° między krawędziami w węźle
    const dirAt = (c, nid) => { const p = c.pts, k = Math.min(p.length - 1, 3); const [x0, z0] = c.a === nid ? p[0] : p[p.length - 1], [x1, z1] = c.a === nid ? p[k] : p[p.length - 1 - k]; return Math.atan2(z1 - z0, x1 - x0); };
    let edges = accepted;
    for (let pass = 0; pass < 3; pass++) {
        const drop = new Set();
        nodes.forEach((n) => {
            const inc = edges.filter((c) => !drop.has(c) && (c.a === n.id || c.b === n.id));
            for (let i = 0; i < inc.length; i++) for (let j = i + 1; j < inc.length; j++) {
                const d = Math.abs(wrapAngle(dirAt(inc[i], n.id) - dirAt(inc[j], n.id)));
                if (d < 35 * Math.PI / 180) { const v = [inc[i], inc[j]].sort((p, q) => p.prio - q.prio || (p.tree ? 1 : 0) - (q.tree ? 1 : 0) || q.len - p.len)[0]; drop.add(v); }
            }
        });
        if (!drop.size) break;
        // usuwaj tylko, jeśli graf pozostaje spójny
        drop.forEach((d) => { const rest = edges.filter((c) => c !== d); if (connected(nodes, rest)) edges = rest; });
    }

    // 4) zostaw największą spójną składową, przenumeruj
    const used = largestComponent(nodes, edges);
    const map = new Map(), N2 = [];
    nodes.forEach((n) => { if (used.has(n.id)) { map.set(n.id, N2.length); N2.push({ id: N2.length, x: n.x, z: n.z, e: [], kind: "x", tag: n.tag }); } });
    const E2 = [];
    edges.forEach((c) => {
        if (!map.has(c.a) || !map.has(c.b)) return;
        const kind = c.kind, e = { id: E2.length, a: map.get(c.a), b: map.get(c.b), kind, half: ROADS[kind].half, forced: c.prio > 0, path: makePath(c.pts) };
        N2[e.a].e.push(e.id); N2[e.b].e.push(e.id); E2.push(e);
    });
    // 5) ronda: węzeł oznaczony "round" (albo najbliższy stopnia ≥ 3), z odpowiednio długimi krawędziami
    N2.filter((n) => n.tag === "round").forEach((n) => {
        if (n.e.length >= 3 && n.e.every((id) => E2[id].path.len > 60)) { n.kind = "round"; n.R0 = RB.R0; n.R1 = RB.R1; }
    });
    if (!N2.some((n) => n.kind === "round")) { // jedno rondo na każdej mapie, w środku wioski lub mapy
        const c = W / 2, pick = N2.filter((n) => n.e.length >= 3 && n.e.every((id) => E2[id].path.len > 70 && E2[id].kind !== "highway"))
            .sort((p, q) => (q.tag === "village") - (p.tag === "village") || Math.hypot(p.x - c, p.z - c) - Math.hypot(q.x - c, q.z - c))[0];
        if (pick) { pick.kind = "round"; pick.R0 = RB.R0; pick.R1 = RB.R1; }
    }
    // 6) promienie przycięcia węzłów
    N2.forEach((n) => {
        const maxHalf = Math.max(...n.e.map((id) => E2[id].half));
        n.half = maxHalf;
        n.r = n.kind === "round" ? n.R1 + 1 : n.e.length >= 3 ? maxHalf + 3 : n.e.length === 2 ? maxHalf * 0.6 : 0;
    });
    const g = { nodes: N2, edges: E2, rivers, W, lanes: new Map() };
    buildRoadHash(g);
    return g;
}
function connected(nodes, edges) {
    const ids = new Set(); edges.forEach((c) => { ids.add(c.a); ids.add(c.b); });
    const adj = new Map(); edges.forEach((c) => { (adj.get(c.a) || adj.set(c.a, []).get(c.a)).push(c.b); (adj.get(c.b) || adj.set(c.b, []).get(c.b)).push(c.a); });
    const first = ids.values().next().value, seen = new Set([first]), st = [first];
    while (st.length) { const v = st.pop(); (adj.get(v) || []).forEach((w) => { if (!seen.has(w)) { seen.add(w); st.push(w); } }); }
    return seen.size === ids.size;
}
function largestComponent(nodes, edges) {
    const adj = new Map(); edges.forEach((c) => { (adj.get(c.a) || adj.set(c.a, []).get(c.a)).push(c.b); (adj.get(c.b) || adj.set(c.b, []).get(c.b)).push(c.a); });
    let best = new Set();
    const done = new Set();
    adj.forEach((v, k) => {
        if (done.has(k)) return;
        const seen = new Set([k]), st = [k];
        while (st.length) { const x = st.pop(); adj.get(x).forEach((w) => { if (!seen.has(w)) { seen.add(w); st.push(w); } }); }
        seen.forEach((x) => done.add(x));
        if (seen.size > best.size) best = seen;
    });
    return best;
}

// ---------- zapytania przestrzenne ----------
function buildRoadHash(g) {
    const h = new Map();
    const put = (x0, z0, x1, z1, item) => {
        for (let i = Math.floor(x0 / HCELL); i <= Math.floor(x1 / HCELL); i++)
            for (let j = Math.floor(z0 / HCELL); j <= Math.floor(z1 / HCELL); j++) { const k = i * 65536 + j; if (!h.has(k)) h.set(k, []); h.get(k).push(item); }
    };
    g.edges.forEach((e) => {
        const p = e.path, m = e.half + 1;
        for (let i = 0; i < p.n - 1; i++) put(Math.min(p.x[i], p.x[i + 1]) - m, Math.min(p.z[i], p.z[i + 1]) - m, Math.max(p.x[i], p.x[i + 1]) + m, Math.max(p.z[i], p.z[i + 1]) + m, { e, i });
    });
    g.nodes.forEach((n) => { const r = (n.kind === "round" ? n.R1 : n.r) + 1; if (r > 1) put(n.x - r, n.z - r, n.x + r, n.z + r, { n }); });
    g.hash = h;
}
// najbliższy punkt osi drogi: { e, s, d, half, x, z, tx, tz } albo null, jeśli nic w zasięgu ~1 komórki
const _rq = { e: null, s: 0, d: 0, half: 0, x: 0, z: 0, tx: 0, tz: 0, node: null };
function roadQuery(x, z, out) {
    out = out || _rq;
    out.e = null; out.node = null; out.d = Infinity;
    const ci = Math.floor(x / HCELL), cj = Math.floor(z / HCELL);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
        const list = G.hash.get(i * 65536 + j); if (!list) continue;
        for (const it of list) {
            if (it.n) {
                const n = it.n, d = Math.hypot(x - n.x, z - n.z);
                if (n.kind === "round") { const dr = Math.abs(d - (n.R0 + n.R1) / 2), half = (n.R1 - n.R0) / 2; if (dr - half < out.d - out.half) { out.d = dr; out.half = half; out.node = n; out.e = null; } }
                else if (d < n.r && d - n.r < out.d - out.half) { out.d = d; out.half = n.r; out.node = n; out.e = null; }
                continue;
            }
            const p = it.e.path, k = it.i, r = distToSeg(x, z, p.x[k], p.z[k], p.x[k + 1], p.z[k + 1]);
            if (r.d - it.e.half < out.d - out.half) {
                out.d = r.d; out.half = it.e.half; out.e = it.e; out.node = null;
                out.s = p.cum[k] + (p.cum[k + 1] - p.cum[k]) * r.t;
                const l = p.cum[k + 1] - p.cum[k] || 1; out.tx = (p.x[k + 1] - p.x[k]) / l; out.tz = (p.z[k + 1] - p.z[k]) / l;
                out.x = p.x[k] + (p.x[k + 1] - p.x[k]) * r.t; out.z = p.z[k] + (p.z[k + 1] - p.z[k]) * r.t;
            }
        }
    }
    return out;
}
function onRoad(x, z) {
    const q = roadQuery(x, z);
    if (q.node && q.node.kind === "round") { const d = Math.hypot(x - q.node.x, z - q.node.z); return d > q.node.R0 && d < q.node.R1 + 0.5; }
    return q.d < q.half;
}
// najbliższa krawędź w dowolnej odległości (do „R” i spawnów)
function nearestEdge(x, z) {
    let best = null, bd = Infinity, bs = 0;
    G.edges.forEach((e) => { const p = e.path;
        for (let i = 0; i < p.n - 1; i++) { const r = distToSeg(x, z, p.x[i], p.z[i], p.x[i + 1], p.z[i + 1]); if (r.d < bd) { bd = r.d; best = e; bs = p.cum[i] + (p.cum[i + 1] - p.cum[i]) * r.t; } } });
    return { e: best, s: bs, d: bd };
}
function nearestNode(x, z) { return G.nodes.reduce((a, b) => (dist2(b.x, b.z, x, z) < dist2(a.x, a.z, x, z) ? b : a)); }
// losowy punkt przy krawędzi jezdni, z dala od węzłów
function randomRoadSpot(rand, filter) {
    rand = rand || Math.random;
    for (let t = 0; t < 60; t++) {
        const e = G.edges[Math.floor(rand() * G.edges.length)];
        const ta = G.nodes[e.a].r + 12, tb = G.nodes[e.b].r + 12;
        if (e.path.len - ta - tb < 10) continue;
        const s = ta + rand() * (e.path.len - ta - tb), o = pathAt(e.path, s, {}), side = rand() < 0.5 ? -1 : 1, off = side * (e.half - 2);
        const spot = { x: o.x - o.tz * off, z: o.z + o.tx * off, e, s, side, tx: o.tx, tz: o.tz };
        if (!filter || filter(spot)) return spot;
    }
    return null;
}

// ---------- ścieżki pasów i łączniki na skrzyżowaniach ----------
// pas: krawędź e, kierunek fwd (a→b), indeks pasa k (0 = prawy/zewnętrzny przy osi). Ścieżka przycięta do węzłów.
function trimOf(n) { return n.kind === "round" ? n.R1 + 2 : n.r; }
function lanePath(e, fwd, k) {
    const key = e.id * 8 + (fwd ? 0 : 4) + (k || 0);
    let p = G.lanes.get(key);
    if (p) return p;
    const base = fwd ? e.path : (e.rev || (e.rev = reversePath(e.path)));
    const off = ROADS[e.kind].off[Math.min(k || 0, ROADS[e.kind].off.length - 1)];
    const n0 = G.nodes[fwd ? e.a : e.b], n1 = G.nodes[fwd ? e.b : e.a];
    let s0 = trimOf(n0), s1 = base.len - trimOf(n1);
    if (s1 - s0 < 4) { const m = base.len / 2; s0 = m - 2; s1 = m + 2; }
    p = makePath(offsetPts(base, off, s0, s1, 3));
    p.e = e; p.fwd = fwd; p.k = k || 0; p.to = n1.id; p.from = n0.id;
    G.lanes.set(key, p);
    return p;
}
// łącznik od końca pasa „pin” do początku pasa „pout” przez węzeł n (rondo: przeciwnie do ruchu wskazówek zegara)
function connector(n, pin, pout) {
    const a = pathAt(pin, pin.len, {}), b = pathAt(pout, 0, {}), pts = [[a.x, a.z]];
    if (n.kind === "round") {
        const rr = (n.R0 + n.R1) / 2 + (pin.k ? 2.5 : 0);
        let t0 = Math.atan2(a.z - n.z, a.x - n.x) - 0.35, t1 = Math.atan2(b.z - n.z, b.x - n.x) + 0.35;
        while (t1 > t0) t1 -= Math.PI * 2;
        if (t0 - t1 < 0.3) t1 -= Math.PI * 2;
        const steps = Math.max(3, Math.ceil((t0 - t1) * rr / 3));
        for (let k = 0; k <= steps; k++) { const t = t0 + (t1 - t0) * k / steps; pts.push([n.x + Math.cos(t) * rr, n.z + Math.sin(t) * rr]); }
    } else {
        const cr = a.tx * b.tz - a.tz * b.tx, dot = a.tx * b.tx + a.tz * b.tz;
        let cx, cz;
        if (Math.abs(cr) > 0.15) { // przecięcie prostych pasów
            const t = ((b.x - a.x) * b.tz - (b.z - a.z) * b.tx) / cr;
            cx = a.x + a.tx * t; cz = a.z + a.tz * t;
            const lim = 45; if (Math.hypot(cx - a.x, cz - a.z) > lim || Math.hypot(cx - b.x, cz - b.z) > lim) { cx = (a.x + b.x) / 2; cz = (a.z + b.z) / 2; }
        } else if (dot > 0) { cx = (a.x + b.x) / 2; cz = (a.z + b.z) / 2; }
        else { cx = (a.x + b.x) / 2 + a.tx * 9; cz = (a.z + b.z) / 2 + a.tz * 9; } // zawracanie na ślepym końcu
        for (let k = 1; k < 8; k++) { const t = k / 8, u = 1 - t; pts.push([u * u * a.x + 2 * u * t * cx + t * t * b.x, u * u * a.z + 2 * u * t * cz + t * t * b.z]); }
    }
    pts.push([b.x, b.z]);
    const p = makePath(pts); p.conn = true; p.node = n.id;
    return p;
}
// krawędzie wychodzące z węzła n (poza „from”, chyba że to ślepy koniec)
function exits(nid, fromEdge) {
    const n = G.nodes[nid], list = n.e.filter((id) => id !== fromEdge);
    return list.length ? list : n.e.slice();
}
// Dijkstra po grafie: lista krawędzi od węzła a do b (opcjonalnie z wykluczonymi krawędziami)
function shortestPath(a, b, banned) {
    const dist = new Float64Array(G.nodes.length).fill(Infinity), prev = new Int32Array(G.nodes.length).fill(-1), done = new Uint8Array(G.nodes.length);
    dist[a] = 0;
    for (;;) {
        let u = -1, best = Infinity;
        for (let i = 0; i < dist.length; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
        if (u < 0 || u === b) break;
        done[u] = 1;
        for (const eid of G.nodes[u].e) {
            if (banned && banned.has(eid)) continue;
            const e = G.edges[eid], v = e.a === u ? e.b : e.a, d = best + e.path.len;
            if (d < dist[v]) { dist[v] = d; prev[v] = eid; }
        }
    }
    if (!isFinite(dist[b])) return null;
    const out = []; let v = b;
    while (v !== a) { const eid = prev[v], e = G.edges[eid]; out.unshift(eid); v = e.a === v ? e.b : e.a; }
    return { edges: out, len: dist[b] };
}

// ---------- geometria jezdni ----------
function GeoBuilder() { this.pos = []; this.idx = []; this.uv = []; }
GeoBuilder.prototype.strip = function (left, right, y, yR) { // dwie równoległe listy punktów → pas trójkątów
    const base = this.pos.length / 3;
    for (let i = 0; i < left.length; i++) {
        this.pos.push(left[i][0], y, left[i][1], right[i][0], yR == null ? y : yR, right[i][1]);
        this.uv.push(0, i, 1, i);
        if (i) { const k = base + (i - 1) * 2; this.idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
};
GeoBuilder.prototype.wall = function (line, y0, y1) { // pionowa ściana wzdłuż linii (dwustronny materiał)
    const base = this.pos.length / 3;
    for (let i = 0; i < line.length; i++) {
        this.pos.push(line[i][0], y0, line[i][1], line[i][0], y1, line[i][1]);
        this.uv.push(i, 0, i, 1);
        if (i) { const k = base + (i - 1) * 2; this.idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
};
GeoBuilder.prototype.disk = function (x, z, r0, r1, y, seg) {
    const base = this.pos.length / 3; seg = seg || 32;
    for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); this.pos.push(x + c * r0, y, z + s * r0, x + c * r1, y, z + s * r1); this.uv.push(0, i, 1, i); }
    for (let i = 0; i < seg; i++) { const k = base + i * 2; this.idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
};
GeoBuilder.prototype.mesh = function (mat, opts) {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    if (opts && opts.receive) m.receiveShadow = true;
    return m;
};
function ribbon(gb, p, s0, s1, offL, offR, y, step) {
    if (s1 - s0 < 0.5) return;
    gb.strip(offsetPts(p, offL, s0, s1, step), offsetPts(p, offR, s0, s1, step), y);
}
function dashes(gb, p, s0, s1, off, w, y, dash, gap) {
    for (let s = s0; s + dash <= s1; s += dash + gap) ribbon(gb, p, s, s + dash, off - w / 2, off + w / 2, y, dash);
}

// buduje jezdnie, linie, chodniki, barierki, mosty i wodę; zwraca kolizje ścian (barierki, brzegi)
function buildRoadMeshes(M, group, addSeg) {
    const asphalt = new GeoBuilder(), lines = new GeoBuilder(), walks = new GeoBuilder(), curbs = new GeoBuilder(), rails = new GeoBuilder(), water = new GeoBuilder(), islands = new GeoBuilder(), edgeLines = new GeoBuilder();
    const urban = M.kind === "city" || M.kind === "neon";
    const crossings = []; // fragmenty krawędzi nad rzeką
    G.edges.forEach((e) => {
        const p = e.path, A = G.nodes[e.a], B = G.nodes[e.b];
        const sa = A.kind === "round" ? A.R1 - 1 : 0, sb = p.len - (B.kind === "round" ? B.R1 - 1 : 0);
        ribbon(asphalt, p, sa, sb, -e.half, e.half, 0.03, 3);
        const ta = trimOf(A) + 1.5, tb = p.len - trimOf(B) - 1.5;
        if (tb - ta > 4) {
            if (e.kind === "highway") {
                ribbon(lines, p, ta, tb, -0.45, -0.2, 0.045, 4); ribbon(lines, p, ta, tb, 0.2, 0.45, 0.045, 4);
                [-1, 1].forEach((sd) => dashes(lines, p, ta, tb, sd * 6.05, 0.22, 0.045, 5, 7));
            } else dashes(lines, p, ta, tb, 0, 0.22, 0.045, 4, 5);
            if (e.kind !== "local") [-1, 1].forEach((sd) => ribbon(edgeLines, p, ta, tb, sd * (e.half - 0.55) - 0.1, sd * (e.half - 0.55) + 0.1, 0.044, 4));
            if (urban && e.kind !== "highway") [-1, 1].forEach((sd) => {
                const s0 = ta + 1, s1 = tb - 1; if (s1 - s0 < 3) return;
                walks.strip(offsetPts(p, sd * (e.half + 0.15), s0, s1, 4), offsetPts(p, sd * (e.half + 3), s0, s1, 4), 0.16);
                curbs.wall(offsetPts(p, sd * (e.half + 0.15), s0, s1, 4), 0.02, 0.16);
            });
            if (e.kind === "highway") [-1, 1].forEach((sd) => {
                const line = offsetPts(p, sd * (e.half + 0.5), ta + 2, tb - 2, 4);
                rails.wall(line, 0.35, 0.95);
                for (let i = 0; i < line.length - 1; i++) addSeg(line[i][0], line[i][1], line[i + 1][0], line[i + 1][1], 0.3);
            });
        }
        // mosty nad rzeką
        G.rivers.forEach((r) => {
            let s0 = -1, s1 = -1;
            for (let s = 0; s <= p.len; s += 2) {
                const o = pathAt(p, s, {});
                let d = Infinity; for (let k = 0; k < r.pts.length - 1; k++) d = Math.min(d, distToSeg(o.x, o.z, r.pts[k][0], r.pts[k][1], r.pts[k + 1][0], r.pts[k + 1][1]).d);
                if (d < r.half + 5) { if (s0 < 0) s0 = s; s1 = s; }
            }
            if (s0 >= 0) { crossings.push({ e, s0, s1 }); [-1, 1].forEach((sd) => {
                const line = offsetPts(p, sd * (e.half + 0.35), s0, s1, 2);
                rails.wall(line, 0.03, 1.05);
                for (let i = 0; i < line.length - 1; i++) addSeg(line[i][0], line[i][1], line[i + 1][0], line[i + 1][1], 0.3);
            }); }
        });
    });
    G.nodes.forEach((n) => {
        if (n.kind === "round") {
            asphalt.disk(n.x, n.z, n.R0, n.R1, 0.031, 48);
            islands.disk(n.x, n.z, 0, n.R0, 0.25, 32);
            curbs.wall(Array.from({ length: 33 }, (_, i) => [n.x + Math.cos(i / 32 * Math.PI * 2) * n.R0, n.z + Math.sin(i / 32 * Math.PI * 2) * n.R0]), 0.02, 0.25);
        } else if (n.r > 0) asphalt.disk(n.x, n.z, 0, n.r, 0.031, 24);
        else { const e = G.edges[n.e[0]]; asphalt.disk(n.x, n.z, 0, e.half, 0.031, 20); } // ślepy koniec: zaokrąglony plac do zawracania
    });
    // rzeka/kanał: woda i brzegi (kolizje poza mostami)
    G.rivers.forEach((r) => {
        const rp = makePath(r.pts);
        water.strip(offsetPts(rp, -r.half, 0, rp.len, 6), offsetPts(rp, r.half, 0, rp.len, 6), 0.012);
        [-1, 1].forEach((sd) => {
            const bank = offsetPts(rp, sd * r.half, 0, rp.len, 6);
            if (r.canal) curbs.wall(bank, -0.4, 0.15);
            for (let i = 0; i < bank.length - 1; i++) {
                const [ax, az] = bank[i], [bx, bz] = bank[i + 1], mx = (ax + bx) / 2, mz = (az + bz) / 2;
                const q = roadQuery(mx, mz);
                if (q.d < q.half + 3) continue; // tu przechodzi most
                addSeg(ax, az, bx, bz, 0.4);
            }
        });
    });
    const night = !!M.night;
    const add = (gb, mat, rec) => { const m = gb.mesh(mat, { receive: rec }); if (m) group.add(m); return m; };
    add(asphalt, new THREE.MeshStandardMaterial({ color: M.road, roughness: 0.92 }), true);
    add(lines, new THREE.MeshBasicMaterial({ color: M.line }));
    add(edgeLines, new THREE.MeshBasicMaterial({ color: M.line, transparent: true, opacity: 0.75 }));
    add(walks, new THREE.MeshStandardMaterial({ color: night ? "#2C2F3A" : "#C9CDD3", roughness: 1 }), true);
    add(curbs, new THREE.MeshStandardMaterial({ color: night ? "#3A3D48" : "#9EA3AB", roughness: 1, side: THREE.DoubleSide }));
    add(rails, new THREE.MeshStandardMaterial({ color: night ? "#8A90A8" : "#B8BEC6", metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }));
    add(islands, new THREE.MeshStandardMaterial({ color: M.kind === "winter" ? "#E4ECF2" : M.kind === "desert" ? "#C9A46C" : "#5E9E55", roughness: 1 }));
    add(water, new THREE.MeshStandardMaterial({ color: night ? "#1B3A6B" : M.kind === "winter" ? "#8FB6CC" : "#3C7FB0", roughness: 0.25, metalness: 0.2, emissive: night ? "#0D1C40" : "#000000" }), true);
    return crossings;
}
