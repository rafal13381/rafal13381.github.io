// Autostrada — wyścigi: trasy wyliczane z grafu (sprint i okrążenia), bramki, odliczanie, rywale AI, wynik i rekordy.

const RACE_NAMES = ["Nocny sprint", "Pętla dzielnic", "Wyścig o świcie", "Rajd przez most", "Szybka obwodnica", "Krąg ronda", "Ucieczka na skraj", "Sprint kurierów"];
const RIVAL_COLORS = ["#E5484D", "#12A594", "#F5A524"];
let RACE = null;

function centerPath(e, fwd) {
    const key = e.id * 8 + (fwd ? 3 : 7);
    let p = G.lanes.get(key);
    if (p) return p;
    const base = fwd ? e.path : (e.rev || (e.rev = reversePath(e.path)));
    const n0 = G.nodes[fwd ? e.a : e.b], n1 = G.nodes[fwd ? e.b : e.a];
    let s0 = trimOf(n0), s1 = base.len - trimOf(n1);
    if (s1 - s0 < 4) { const m = base.len / 2; s0 = m - 2; s1 = m + 2; }
    p = makePath(offsetPts(base, 0, s0, s1, 3));
    p.e = e; p.fwd = fwd; p.k = 0; p.to = n1.id; p.from = n0.id;
    G.lanes.set(key, p);
    return p;
}
// lista krawędzi → kroki {e, fwd} od węzła startowego
function routeSteps(start, edges) {
    const steps = []; let v = start;
    for (const id of edges) { const e = G.edges[id], fwd = e.a === v; steps.push({ e, fwd }); v = fwd ? e.b : e.a; }
    return steps;
}
function routePath(steps, loop) {
    const pts = [];
    const push = (p) => { for (let i = 0; i < p.n; i++) { const q = [p.x[i], p.z[i]]; const l = pts[pts.length - 1]; if (!l || Math.hypot(l[0] - q[0], l[1] - q[1]) > 0.5) pts.push(q); } };
    steps.forEach((st, i) => {
        const cp = centerPath(st.e, st.fwd);
        push(cp);
        const nx = steps[i + 1] || (loop ? steps[0] : null);
        if (nx) push(connector(G.nodes[cp.to], cp, centerPath(nx.e, nx.fwd)));
    });
    return makePath(pts);
}
function buildRaces(R) {
    races = [];
    const M = mapSpec(), nodes = G.nodes.filter((n) => n.e.length >= 2);
    const tryAdd = (r) => { if (r && races.every((o) => Math.hypot(o.start.x - r.start.x, o.start.z - r.start.z) > 120)) races.push(r); };
    for (let t = 0; t < 60 && races.length < 2; t++) { // sprinty
        const A = nodes[Math.floor(R() * nodes.length)], B = nodes[Math.floor(R() * nodes.length)], W = nodes[Math.floor(R() * nodes.length)];
        const dAB = Math.hypot(A.x - B.x, A.z - B.z);
        if (dAB < 500 || dAB > 1100 || Math.hypot(W.x - A.x, W.z - A.z) < 220 || Math.hypot(W.x - B.x, W.z - B.z) < 220) continue;
        const p1 = shortestPath(A.id, W.id), p2 = p1 && shortestPath(W.id, B.id);
        if (!p1 || !p2 || p1.edges[p1.edges.length - 1] === p2.edges[0]) continue;
        const edges = p1.edges.concat(p2.edges);
        if (new Set(edges).size !== edges.length) continue;
        const len = p1.len + p2.len;
        if (len < 1000 || len > 2600) continue;
        tryAdd(makeRace(routeSteps(A.id, edges), false, 1, races.length, M, R));
    }
    for (let t = 0; t < 60 && races.length < 4; t++) { // okrążenia
        const A = nodes[Math.floor(R() * nodes.length)], B = nodes[Math.floor(R() * nodes.length)];
        const d = Math.hypot(A.x - B.x, A.z - B.z);
        if (d < 280 || d > 650) continue;
        const p1 = shortestPath(A.id, B.id); if (!p1) continue;
        const p2 = shortestPath(B.id, A.id, new Set(p1.edges)); if (!p2) continue;
        const len = p1.len + p2.len;
        if (len < 1100 || len > 3000) continue;
        tryAdd(makeRace(routeSteps(A.id, p1.edges.concat(p2.edges)), true, 2, races.length, M, R));
    }
    races.forEach((r) => buildStartGantry(r, M));
}
function makeRace(steps, loop, laps, k, M, R) {
    const path = routePath(steps, loop);
    if (path.len < 600) return null;
    // bramki co ~150 m i na ostrych zakrętach
    const gates = [];
    let lastS = 0;
    const o = {}, o2 = {};
    for (let s = 40; s < path.len - 20; s += 6) {
        pathAt(path, s, o); pathAt(path, Math.min(path.len, s + 20), o2);
        const sharp = Math.abs(wrapAngle(Math.atan2(o2.tx, o2.tz) - Math.atan2(o.tx, o.tz))) > 0.7;
        if (s - lastS >= 150 || (sharp && s - lastS > 45)) { gates.push(gateAt(path, s)); lastS = s; }
    }
    gates.push(gateAt(path, loop ? path.len - 1 : path.len - 2)); // meta (dla okrążeń: linia start/meta)
    const st = pathAt(path, 14, {});
    const r1 = Math.round((70 + path.len * laps / 1000 * 55) * (1 + M.price / 1500) / 5) * 5;
    return { id: M.id + "-r" + k, name: RACE_NAMES[(M.seed + k * 3) % RACE_NAMES.length], loop, laps, path, gates, len: path.len * laps,
        start: { x: st.x, z: st.z, h: Math.atan2(st.tx, st.tz) }, rewards: [r1, Math.round(r1 / 2 / 5) * 5, Math.round(r1 / 4 / 5) * 5], entry: Math.max(5, Math.round(r1 * 0.1 / 5) * 5) };
}
function gateAt(path, s) {
    const o = pathAt(path, s, {}), q = roadQuery(o.x, o.z), half = (q.half || 7) + 1.5;
    return { s, x: o.x, z: o.z, tx: o.tx, tz: o.tz, half, ax: o.x - o.tz * half, az: o.z + o.tx * half, bx: o.x + o.tz * half, bz: o.z - o.tx * half };
}
function checkerTexture() {
    const c = document.createElement("canvas"); c.width = 128; c.height = 32;
    const g = c.getContext("2d");
    for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? "#111" : "#FFF"; g.fillRect(i * 8, j * 8, 8, 8); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildStartGantry(r, M) {
    const g = new THREE.Group(), gt = gateAt(r.path, 8), w = gt.half * 2;
    const poleM = new THREE.MeshStandardMaterial({ color: "#2A2D33", metalness: 0.5 });
    [-1, 1].forEach((sd) => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.35, 6, 0.35), poleM); p.position.set(sd * gt.half, 3, 0); g.add(p); });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, 0.2), [poleM, poleM, poleM, poleM, new THREE.MeshBasicMaterial({ map: checkerTexture() }), new THREE.MeshBasicMaterial({ map: checkerTexture() })]);
    banner.position.y = 6.2; g.add(banner);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(w - 3, 1.2), new THREE.MeshBasicMaterial({ map: checkerTexture(), transparent: true, opacity: 0.9 }));
    line.rotation.x = -Math.PI / 2; line.position.y = 0.06; g.add(line);
    g.position.set(gt.x, 0, gt.z); g.rotation.y = Math.atan2(gt.tx, gt.tz);
    world.add(g);
    [-1, 1].forEach((sd) => addCollider({ type: "circle", x: gt.x - gt.tz * sd * gt.half, z: gt.z + gt.tx * sd * gt.half, r: 0.3 }));
}

// ---------- przebieg wyścigu ----------
const raceActive = () => !!RACE;
const raceRivals = () => (RACE ? RACE.rivals : []);
function racePrompt(slow) {
    if (RACE) return setPrompt("");
    const r = races.find((x) => Math.hypot(x.start.x - P.x, x.start.z - P.z) < 13);
    if (!r || !slow) return false;
    const rec = S.records[r.id];
    const sub = (r.loop ? r.laps + " okr." : "sprint") + " · " + (r.len / 1000).toFixed(1).replace(".", ",") + " km · nagrody " + r.rewards.join(" / ") + " · rekord " + (rec ? fmtTime(rec) : "brak");
    const wanted = S.heat >= 1, poor = S.coins < r.entry;
    return setPrompt("race" + r.id + poor + wanted, [r.name, sub], [{ label: wanted ? "Najpierw zgub policję" : "Startuj (wpisowe " + r.entry + ")", disabled: wanted || poor, run: () => startRace(r) }]);
}
function startRace(r) {
    S.coins -= r.entry;
    cancelChallenge();
    const st = r.path, place = (s, off) => { const o = pathAt(st, s, {}); return { x: o.x - o.tz * off, z: o.z + o.tx * off, h: Math.atan2(o.tx, o.tz) }; };
    const me = place(14, -2.6);
    P.x = me.x; P.z = me.z; P.h = me.h; P.vx = P.vz = P.w = 0; P.steer = 0; P.speed = 0;
    const playerV = EC.vmax / KMH;
    const rivals = [[14, 2.6], [6, -2.6], [6, 2.6]].map(([s, off], i) => {
        const civ = i === 1 ? CARS.find((c) => c.id === "kometa") : CARS[(i * 2 + 3) % CARS.length];
        const mesh = buildCar(civ, { color: RIVAL_COLORS[i], finish: "metal", spoiler: i === 2 ? 2 : 0 }, { simple: true });
        world.add(mesh);
        const p = place(s, off);
        return { x: p.x, z: p.z, h: p.h, v: 0, s, off, baseOff: off, skill: 0.9 + i * 0.035 + Math.random() * 0.03, vmax: clamp(playerV * 0.93, 33, 62), mesh, shape: civ.shape, lap: 0, total: s, done: false, wait: 0, name: ["Rywal czerwony", "Rywal turkusowy", "Rywal żółty"][i] };
    });
    // przerzedzenie ruchu na czas wyścigu
    traffic.forEach((t, i) => { if (i % 3 !== 0 || Math.hypot(t.x - P.x, t.z - P.z) < 80) t.hidden = true; });
    const gates = r.gates.map((g, i) => {
        const grp = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: "#7AE7FF", emissive: "#7AE7FF", emissiveIntensity: 0.25, transparent: true, opacity: 0.9 });
        [-1, 1].forEach((sd) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 4, 8), m); p.position.set(sd * g.half, 2, 0); grp.add(p); });
        const bar = new THREE.Mesh(new THREE.BoxGeometry(g.half * 2, 0.3, 0.3), m); bar.position.y = 4; grp.add(bar);
        const ln = new THREE.Mesh(new THREE.PlaneGeometry(g.half * 2, 0.6), new THREE.MeshBasicMaterial({ color: "#7AE7FF", transparent: true, opacity: 0.5 })); ln.rotation.x = -Math.PI / 2; ln.position.y = 0.07; grp.add(ln);
        grp.position.set(g.x, 0, g.z); grp.rotation.y = Math.atan2(g.tx, g.tz);
        world.add(grp);
        return { grp, m };
    });
    RACE = { r, phase: "count", t: 3.2, gi: 0, lap: 0, time: 0, rivals, gates, s: 14, off: 0, finishT: 0, place: 0, lastCount: 4, px: P.x, pz: P.z };
    inputLock = true;
    $("hRace").hidden = false;
    highlightGates();
    updateCamera(0, true);
    save(); renderShop();
}
function highlightGates() {
    RACE.gates.forEach((g, i) => {
        g.grp.visible = i >= RACE.gi && i <= RACE.gi + 2;
        g.m.emissiveIntensity = i === RACE.gi ? 1.6 : 0.2;
        g.m.opacity = i === RACE.gi ? 0.95 : 0.45;
    });
}
function raceGuide() { if (!RACE || RACE.phase === "done") return null; const g = RACE.r.gates[RACE.gi]; return g; }
function updateRace(dt) {
    if (!RACE) return;
    const R0 = RACE, r = R0.r;
    if (R0.phase === "count") {
        R0.t -= dt;
        const n = Math.ceil(R0.t);
        if (n !== R0.lastCount && n > 0 && n <= 3) { R0.lastCount = n; bigText(String(n), r.name, 900); }
        if (R0.t <= 0) { R0.phase = "run"; inputLock = false; bigText("Start!", "", 800); }
        updateRivals(dt, false);
        return;
    }
    if (R0.phase === "run") R0.time += dt;
    if (cs().dmg >= 100) return raceAbort("Auto rozbite — wyścig przerwany");
    // postęp gracza: rzut na trasę w oknie wokół ostatniej pozycji
    const path = r.path; let best = R0.s, bd = Infinity;
    for (let s = R0.s - 30; s <= R0.s + 60; s += 3) { const ss = r.loop ? (s + path.len) % path.len : clamp(s, 0, path.len); const o = pathAt(path, ss, _la); const d = dist2(o.x, o.z, P.x, P.z); if (d < bd) { bd = d; best = ss; } }
    if (r.loop && best < R0.s - path.len / 2 && R0.gi === 0 && R0.lap < r.laps) { /* przejście przez metę liczy bramka */ }
    R0.s = best;
    const off = Math.sqrt(bd);
    if (off > 45) { R0.offT = (R0.offT || 0) + dt; if (R0.offT > 10) return raceAbort("Zjechałeś z trasy — wyścig przerwany"); }
    else R0.offT = 0;
    // bramka: przecięcie linii bramki odcinkiem ruchu w tej klatce
    if (R0.phase === "run") {
        const g = r.gates[R0.gi];
        if (segCross(R0.px, R0.pz, P.x, P.z, g.ax, g.az, g.bx, g.bz)) {
            R0.gi++;
            if (R0.gi >= r.gates.length) {
                R0.lap++;
                if (R0.lap >= r.laps) return finishRace();
                R0.gi = 0; message("Okrążenie " + (R0.lap + 1) + " z " + r.laps, "good");
            }
            highlightGates();
        }
    }
    R0.px = P.x; R0.pz = P.z;
    updateRivals(dt, R0.phase === "run");
    // pozycja: całkowity dystans
    const myTotal = R0.lap * path.len + (R0.gi === 0 && R0.s > path.len * 0.8 ? 0 : R0.s);
    R0.place = 1 + R0.rivals.filter((v) => v.done || v.total > myTotal).length;
    const g = r.gates[R0.gi], dg = Math.hypot(g.x - P.x, g.z - P.z);
    setText("hRacePos", R0.place + "/4");
    setText("hRaceInfo", (r.loop ? "okr. " + Math.min(R0.lap + 1, r.laps) + "/" + r.laps + " · " : "") + fmtTime(R0.time) + " · bramka " + (R0.gi + 1) + "/" + r.gates.length + " · " + Math.round(dg) + " m");
}
function updateRivals(dt, go) {
    const r = RACE.r, path = r.path, myTotal = RACE.lap * path.len + RACE.s;
    RACE.rivals.forEach((v) => {
        if (v.gone) return;
        let target = 0;
        if (go || v.done) {
            // prędkość z krzywizny trasy przed rywalem
            const o1 = pathAt(path, v.s % path.len, {}), la = 32, o2 = pathAt(path, Math.min(path.len, v.s % path.len + la), {});
            const ang = Math.abs(wrapAngle(Math.atan2(o2.tx, o2.tz) - Math.atan2(o1.tx, o1.tz)));
            const vc = ang > 0.05 ? Math.sqrt(9.5 * la / ang) : Infinity;
            const lead = v.total - myTotal, band = lead > 200 ? 0.92 : lead > 80 ? 0.97 : lead < -150 ? 1.05 : 1;
            target = Math.min(v.vmax * v.skill * band, vc);
            if (v.done) target = Math.min(target, 10);
            // nie wjeżdżaj w tył innych
            RACE.rivals.forEach((w) => { if (w !== v && !w.gone && w.total > v.total && w.total - v.total < 7 && Math.abs(w.off - v.off) < 2.2) target = Math.min(target, w.v * 0.95); });
            const pf = (P.x - v.x) * Math.sin(v.h) + (P.z - v.z) * Math.cos(v.h), ps = (P.x - v.x) * Math.cos(v.h) - (P.z - v.z) * Math.sin(v.h);
            if (pf > 0 && pf < 9 && Math.abs(ps) < 2.4) v.off += (ps > 0 ? -1 : 1) * dt * 3; // wyprzedzanie gracza
            else v.off += (v.baseOff - v.off) * Math.min(1, dt * 0.6);
            v.off = clamp(v.off, -4.5, 4.5);
        }
        if (v.wait > 0) { v.wait -= dt; target *= 0.5; }
        v.v += clamp(target - v.v, -11 * dt, 6.5 * dt);
        v.s += v.v * dt; v.total += v.v * dt;
        if (r.loop && v.s >= path.len) { v.s -= path.len; v.lap++; }
        if (!v.done && ((r.loop && v.lap >= r.laps) || (!r.loop && v.s >= path.len - 2))) { v.done = true; v.time = RACE.time; if (!r.loop) v.s = path.len - 2; }
        const s = r.loop ? v.s : Math.min(v.s, path.len), o = pathAt(path, s, {});
        v.x = o.x - o.tz * v.off; v.z = o.z + o.tx * v.off;
        v.h += wrapAngle(Math.atan2(o.tx, o.tz) - v.h) * Math.min(1, dt * 8 || 1);
        v.mesh.position.set(v.x, 0, v.z); v.mesh.rotation.y = v.h;
        v.mesh.userData.wheels.forEach((w) => { w.spinner.rotation.x += v.v * dt / v.mesh.userData.WR; });
    });
}
function finishRace() {
    const R0 = RACE, r = R0.r, place = 1 + R0.rivals.filter((v) => v.done).length;
    const reward = r.rewards[place - 1] || 0;
    S.coins += reward;
    const rec = S.records[r.id], record = !rec || R0.time < rec;
    if (record) S.records[r.id] = +R0.time.toFixed(2);
    S.stats.races++; if (place === 1) S.stats.wins++;
    bigText(place === 1 ? "Wygrana!" : place + ". miejsce", fmtTime(R0.time) + (record ? " · nowy rekord" : "") + (reward ? " · +" + reward + " monet" : " · bez nagrody"), 4000);
    if (record) message("Nowy rekord trasy!", "good");
    R0.phase = "done";
    cleanupRace(3);
    save(); renderShop();
}
function raceAbort(text) {
    if (!RACE) return;
    bigText("Przerwany", text || "", 2200);
    cleanupRace(0);
}
function cleanupRace(delay) {
    const R0 = RACE;
    RACE = null; inputLock = false;
    $("hRace").hidden = true;
    traffic.forEach((t) => { t.hidden = false; });
    R0.gates.forEach((g) => { world.remove(g.grp); g.grp.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); });
    const rm = () => R0.rivals.forEach((v) => { if (world) world.remove(v.mesh); disposeCar(v.mesh); });
    if (delay) setTimeout(rm, delay * 1000); else rm();
}
function drawRaceMini(c, X, u) {
    if (!RACE) return;
    const p = RACE.r.path;
    c.strokeStyle = "rgba(122,231,255,.8)"; c.lineWidth = 2 * u; c.beginPath();
    for (let i = 0; i < p.n; i += 2) (i ? c.lineTo(X(p.x[i]), X(p.z[i])) : c.moveTo(X(p.x[i]), X(p.z[i]))); c.stroke();
    const g = RACE.r.gates[RACE.gi]; if (g) miniIcon(c, "target", X(g.x), X(g.z), u * 0.8, "#7AE7FF");
    RACE.rivals.forEach((v) => miniIcon(c, "rival", X(v.x), X(v.z), u));
}

// ---------- panel „Wyścigi i drift” ----------
function renderRaces() {
    const box = $("races"); if (!box) return;
    box.textContent = "";
    races.forEach((r) => {
        const rec = S.records[r.id];
        box.appendChild(shopItem(flagIcon(), r.name, (r.loop ? r.laps + " okrążenia" : "Sprint") + " · " + (r.len / 1000).toFixed(1).replace(".", ",") + " km · nagrody " + r.rewards.join("/") + " · rekord " + (rec ? fmtTime(rec) : "brak"),
            { text: "Trasa", cls: "is-owned" }, false, false, () => setWaypoint(r.start.x, r.start.z, r.name)));
    });
    zones.forEach((z) => {
        const rec = S.drift[z.id];
        box.appendChild(shopItem(swatch("#B54BFF"), z.name + " · drift", "Progi " + z.thresholds.map(fmt).join(" / ") + " pkt · " + (rec ? "najlepszy " + fmt(rec.best) + (rec.medal ? " (" + MEDALS[rec.medal] + ")" : "") : "brak wyniku"),
            { text: "Trasa", cls: "is-owned" }, false, false, () => setWaypoint(z.x, z.z, z.name)));
    });
}
function flagIcon() { const s = document.createElement("span"); s.className = "swatch-car swatch-flag"; return s; }
