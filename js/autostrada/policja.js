// Autostrada — policja: patrole, poziom poszukiwania (gwiazdki 0–5), pościg po grafie i bezpośredni, wzrok,
// ucieczka, złapanie z mandatem, blokady z kolczatką.

const UNITS_BY_STARS = [0, 1, 2, 3, 4, 6];
const POL = { units: [], patrols: [], blocks: [], unseen: 0, escapeT: 0, bustT: 0, spawnT: 0, blockT: 8, fleeT: 0, seen: false, lastStars: 0 };
const stars = () => Math.floor(S.heat);
const policeUnits = () => POL.units;
const roadblockCars = () => { const l = []; POL.blocks.forEach((b) => b.cars.forEach((c) => l.push(c))); return l; };

function policeMesh() { return buildCar(POLICE, { color: "#F4F4F4" }, { simple: true, police: true }); }
function spawnPatrols(R) {
    POL.units = []; POL.patrols = []; POL.blocks = []; POL.unseen = 0; POL.escapeT = 0; POL.bustT = 0; POL.spawnT = 3;
    for (let k = 0; k < 2; k++) {
        const t = spawnTraffic(R);
        world.remove(t.mesh); disposeCar(t.mesh);
        t.mesh = policeMesh(); t.shape = POLICE.shape; t.police = true; t.patrol = true; t.vmax = 12;
        world.add(t.mesh);
        POL.patrols.push(t);
    }
}
function policeAlert(level, text) {
    if (CHEAT.ghost) return;
    const before = stars();
    S.heat = Math.max(S.heat, level + 0.01);
    POL.unseen = 0; POL.escapeT = 0;
    if (stars() > before) { message(text || "Policja cię szuka!", "bad"); POL.spawnT = Math.min(POL.spawnT, 1.5); }
}
function policeRammed(o) {
    if (!o.police || CHEAT.ghost) return;
    if (stars() === 0) policeAlert(1, "Staranowałeś radiowóz! Policja cię szuka");
    else { S.heat = Math.min(5.99, Math.floor(S.heat) + 1.01); message("Atak na policję — poziom poszukiwania rośnie", "bad"); }
}
function policeClear(text) {
    S.heat = 0; POL.unseen = 0; POL.escapeT = 0; POL.bustT = 0;
    POL.units.forEach((u) => { u.mode = "leave"; u.chasing = false; });
    POL.blocks.forEach(removeBlock); POL.blocks = [];
    if (text) message(text, "good");
}
function policeReduce(n, text) {
    const s = Math.max(0, stars() - n);
    if (s === 0) return policeClear(text);
    S.heat = s + 0.01; POL.unseen = 0;
    POL.units.slice(UNITS_BY_STARS[s]).forEach((u) => { u.mode = "leave"; u.chasing = false; });
    message(text, "good");
}

// ---------- wzrok ----------
function canSee(x, z) {
    const range = 70 + 20 * stars(), d = Math.hypot(P.x - x, P.z - z);
    if (d > range) return false;
    const n = Math.floor(d / 6);
    for (let i = 1; i < n; i++) { const t = i / n; if (blocked(x + (P.x - x) * t, z + (P.z - z) * t)) return false; }
    return true;
}
function policeSeesPlayer() {
    if (POL.units.some((u) => u.mode !== "leave" && canSee(u.x, u.z))) return true;
    return POL.patrols.some((p) => !p.removed && canSee(p.x, p.z));
}

// ---------- jednostki pościgowe ----------
function chaseChoose(d, nid) {
    const target = nearestNode(P.x, P.z).id;
    if (nid === target) { // wybierz krawędź skierowaną najbardziej w stronę gracza
        const n = G.nodes[nid];
        return n.e.reduce((best, id) => { const e = G.edges[id], o = e.a === nid ? G.nodes[e.b] : G.nodes[e.a], s = Math.cos(Math.atan2(o.x - n.x, o.z - n.z) - Math.atan2(P.x - n.x, P.z - n.z)); return s > best[1] ? [id, s] : best; }, [n.e[0], -2])[0];
    }
    const sp = shortestPath(nid, target);
    return sp && sp.edges.length ? sp.edges[0] : randomChoose(d, nid, d.path.e ? d.path.e.id : -1);
}
function spawnUnit() {
    const fwdX = Math.sin(camYaw), fwdZ = Math.cos(camYaw);
    for (let t = 0; t < 50; t++) {
        const e = G.edges[Math.floor(Math.random() * G.edges.length)], s = Math.random() * e.path.len, o = pathAt(e.path, s, {});
        const d = Math.hypot(o.x - P.x, o.z - P.z);
        if (d < 180 || d > 260) continue;
        const inView = ((o.x - P.x) * fwdX + (o.z - P.z) * fwdZ) / d > 0.55 && d < mapSpec().fogFar;
        if (inView && t < 40) continue;
        const toward = Math.cos(Math.atan2(P.x - o.x, P.z - o.z) - Math.atan2(o.tx, o.tz)) > 0;
        const lane = toward ? lanePath(e, true, 0) : lanePath(e, false, 0);
        const drv = makeDriver(e, toward, Math.min(lane.len - 1, toward ? s : e.path.len - s), { vmax: 30, aLat: 7.5, choose: chaseChoose, shape: POLICE.shape });
        const mesh = policeMesh(); world.add(mesh);
        const u = { x: drv.x, z: drv.z, h: drv.h, v: 12, shape: POLICE.shape, mesh, mode: "route", drv, chasing: true, police: true, wait: 0, lostT: 0 };
        POL.units.push(u);
        return u;
    }
    return null;
}
function unitCollide(u) {
    const r = 1.1;
    forColliders(u.x, u.z, r + 1, (c) => { if (c.cone) return; const h = circleVs(c, u.x, u.z, r); if (h) { u.x += h.nx * h.pen; u.z += h.nz * h.pen; const vn = Math.sin(u.h) * h.nx + Math.cos(u.h) * h.nz; if (vn < -0.3) u.v *= 0.9; } });
}
function updateUnit(u, dt) {
    const d = Math.hypot(P.x - u.x, P.z - u.z), vmax = (40 + 3 * stars()) ;
    u.sees = u.mode !== "leave" && canSee(u.x, u.z);
    if (u.mode === "route") {
        let target = Math.min(vmax, curveSpeed(u.drv) * 1.1);
        if (u.wait > 0) { u.wait -= dt; target *= 0.3; }
        u.v += clamp(target - u.v, -12 * dt, 7 * dt);
        driverAdvance(u.drv, u.v * dt); driverPose(u.drv, false, dt);
        u.x = u.drv.x; u.z = u.drv.z; u.h = u.drv.h;
        if (d < 45 && u.sees) u.mode = "chase";
    } else if (u.mode === "chase") {
        const lead = clamp(d / 25, 0, 1);
        const tx = P.x + P.vx * 0.6 * lead, tz = P.z + P.vz * 0.6 * lead;
        const goal = Math.atan2(tx - u.x, tz - u.z), turn = clamp(wrapAngle(goal - u.h), -2.4 * dt, 2.4 * dt);
        u.h += turn;
        const pv = Math.hypot(P.vx, P.vz);
        let target = d < 9 ? Math.max(0, pv - 1) : Math.min(vmax, pv + 6 + d * 0.3);
        if (Math.abs(wrapAngle(goal - u.h)) > 1.2) target = Math.min(target, 9);
        if (u.wait > 0) { u.wait -= dt; target *= 0.3; }
        u.v += clamp(target - u.v, -14 * dt, 8 * dt);
        u.x += Math.sin(u.h) * u.v * dt; u.z += Math.cos(u.h) * u.v * dt;
        unitCollide(u);
        u.lostT = u.sees ? 0 : u.lostT + dt;
        if (d > 80 || u.lostT > 4) { // wróć na drogę i jedź grafem
            const q = nearestEdge(u.x, u.z), lf = lanePath(q.e, true, 0), fwd = Math.cos(Math.atan2(lf.x[1] - lf.x[0], lf.z[1] - lf.z[0]) - u.h) > 0;
            u.drv = makeDriver(q.e, fwd, fwd ? q.s : q.e.path.len - q.s, { vmax: 30, aLat: 7.5, choose: chaseChoose, shape: POLICE.shape, v: u.v });
            u.mode = "route";
        }
    } else { // odjazd
        if (!u.drv || u.drv.choose === chaseChoose) { const q = nearestEdge(u.x, u.z); u.drv = makeDriver(q.e, true, q.s, { vmax: 16, shape: POLICE.shape, v: u.v }); }
        u.v += clamp(14 - u.v, -10 * dt, 5 * dt);
        driverAdvance(u.drv, u.v * dt); driverPose(u.drv, false, dt);
        u.x = u.drv.x; u.z = u.drv.z; u.h = u.drv.h;
        if (d > 260) u.gone = true;
    }
    u.mesh.position.set(u.x, 0, u.z); u.mesh.rotation.y = u.h;
    u.mesh.userData.wheels.forEach((w) => { w.spinner.rotation.x += u.v * dt / u.mesh.userData.WR; });
    const sir = u.mesh.userData.siren, on = u.mode !== "leave", ph = Math.floor(performance.now() / 220) % 2;
    sir.red.emissiveIntensity = on && ph ? 3 : 0.2; sir.blue.emissiveIntensity = on && !ph ? 3 : 0.2;
}

// ---------- blokady ----------
function spawnBlock() {
    const q = nearestEdge(P.x, P.z), e = q.e, o = pathAt(e.path, q.s, {});
    const fwd = P.vx * o.tx + P.vz * o.tz >= 0;
    let s = fwd ? q.s + 150 : q.s - 150, edge = e;
    if (s < trimOf(G.nodes[e.a]) + 10 || s > e.path.len - trimOf(G.nodes[e.b]) - 10) { // za węzłem: krawędź najbardziej na wprost
        const nid = fwd ? e.b : e.a, n = G.nodes[nid], dir = Math.atan2(P.vx, P.vz);
        const next = n.e.filter((id) => id !== e.id).map((id) => G.edges[id]).sort((a, b) => {
            const da = a.a === nid ? pathAt(a.path, 30, {}) : pathAt(a.path, a.path.len - 30, {}), db = b.a === nid ? pathAt(b.path, 30, {}) : pathAt(b.path, b.path.len - 30, {});
            return Math.cos(Math.atan2(db.x - n.x, db.z - n.z) - dir) - Math.cos(Math.atan2(da.x - n.x, da.z - n.z) - dir);
        })[0];
        if (!next || next.path.len < 80) return;
        edge = next; s = next.a === nid ? Math.min(60, next.path.len / 2) : Math.max(next.path.len - 60, next.path.len / 2);
    }
    const p = pathAt(edge.path, s, {}), nx = -p.tz, nz = p.tx, side = Math.random() < 0.5 ? 1 : -1, h = Math.atan2(nx, nz);
    const cars = [0.25, 0.75].map((f) => {
        const off = side * edge.half * f, mesh = policeMesh(), c = { x: p.x + nx * off, z: p.z + nz * off, h, v: 0, shape: POLICE.shape, mesh, police: true, static: true };
        mesh.position.set(c.x, 0, c.z); mesh.rotation.y = h; world.add(mesh);
        return c;
    });
    const x1 = p.x - nx * side * edge.half * 0.95, z1 = p.z - nz * side * edge.half * 0.95, x2 = p.x - nx * side * 0.4, z2 = p.z - nz * side * 0.4;
    const spikeLen = Math.hypot(x2 - x1, z2 - z1);
    const spike = new THREE.Mesh(new THREE.BoxGeometry(spikeLen, 0.08, 0.5), new THREE.MeshStandardMaterial({ color: "#2A2D33", metalness: 0.7, roughness: 0.4 }));
    spike.position.set((x1 + x2) / 2, 0.06, (z1 + z2) / 2); spike.rotation.y = Math.atan2(x2 - x1, z2 - z1) - Math.PI / 2;
    world.add(spike);
    POL.blocks.push({ cars, spike, x1, z1, x2, z2, t: 50, x: p.x, z: p.z });
    message("Uwaga: blokada policji przed tobą!", "bad");
}
function removeBlock(b) { b.cars.forEach((c) => { world.remove(c.mesh); disposeCar(c.mesh); }); world.remove(b.spike); b.spike.geometry.dispose(); b.spike.material.dispose(); }
function updateBlocks(dt) {
    POL.blocks = POL.blocks.filter((b) => {
        b.t -= dt;
        const far = Math.hypot(b.x - P.x, b.z - P.z) > 320;
        if (b.t <= 0 || far) { removeBlock(b); return false; }
        if (P.flat <= 0 && distToSeg(P.x, P.z, b.x1, b.z1, b.x2, b.z2).d < 1.3) {
            P.flat = 14; P.vx *= 0.6; P.vz *= 0.6;
            cs().dmg = Math.min(100, cs().dmg + 15 / EC.dur);
            message("Kolczatka! Przebite opony", "bad");
        }
        const ph = Math.floor(performance.now() / 220) % 2;
        b.cars.forEach((c) => { c.mesh.position.set(c.x, 0, c.z); c.mesh.userData.siren.red.emissiveIntensity = ph ? 3 : 0.2; c.mesh.userData.siren.blue.emissiveIntensity = ph ? 0.2 : 3; });
        return true;
    });
}

// ---------- pętla ----------
function updatePolice(dt) {
    const st = stars(), v = Math.hypot(P.vx, P.vz);
    // patrole: łamanie przepisów na oczach policji
    if (st === 0) {
        POL.patrols.forEach((p) => {
            if (p.removed || Math.abs(p.x - P.x) > 90 || Math.abs(p.z - P.z) > 90) return;
            const near = Math.hypot(p.x - P.x, p.z - P.z) < 70;
            if (!near || !canSee(p.x, p.z)) return;
            if (v * KMH > 140) policeAlert(1, "Przekroczenie prędkości na oczach patrolu!");
            else if (D.active && D.t > 0.6) policeAlert(1, "Drift na oczach patrolu!");
            else if (job && job.shady && Math.hypot(p.x - P.x, p.z - P.z) < 25 && Math.random() < dt * 0.15) policeAlert(1, "Patrol zainteresował się twoim ładunkiem!");
        });
    }
    const s2 = stars();
    if (s2 > 0) {
        // dobór liczby jednostek
        const active = POL.units.filter((u) => u.mode !== "leave");
        POL.spawnT -= dt;
        if (active.length < UNITS_BY_STARS[s2] && POL.spawnT <= 0) { spawnUnit(); POL.spawnT = 2.5; }
        // pościg się zaostrza, gdy policja widzi gracza
        const seen = policeSeesPlayer();
        POL.seen = seen;
        if (seen && !CHEAT.ghost) { S.heat = Math.min(5.99, S.heat + dt * (s2 < 3 ? 0.018 : 0.01)); POL.unseen = 0; POL.escapeT = 0; }
        else {
            POL.unseen += dt;
            if (POL.unseen > 5 + 3 * s2) { POL.escapeT += dt; if (POL.escapeT > 3) policeClear("Zgubiłeś pościg!"); }
        }
        // złapanie: radiowóz blisko i gracz prawie stoi
        const close = POL.units.some((u) => u.mode !== "leave" && Math.hypot(u.x - P.x, u.z - P.z) < 6) || roadblockCars().some((c) => Math.hypot(c.x - P.x, c.z - P.z) < 6);
        if (close && v < 5 / KMH) POL.bustT += dt; else POL.bustT = Math.max(0, POL.bustT - dt * 1.5);
        if (POL.bustT >= 3) busted();
        // blokady od 4 gwiazdek
        if (stars() >= 4) { POL.blockT -= dt; if (POL.blockT <= 0 && !POL.blocks.length && v > 8) { spawnBlock(); POL.blockT = 25; } }
    } else { POL.bustT = 0; POL.seen = false; }
    POL.units.forEach((u) => updateUnit(u, dt));
    POL.units = POL.units.filter((u) => { if (u.gone) { world.remove(u.mesh); disposeCar(u.mesh); return false; } return true; });
    updateBlocks(dt);
    POL.patrols.forEach((p) => { const sir = p.mesh.userData.siren; if (sir) { sir.red.emissiveIntensity = 0.2; sir.blue.emissiveIntensity = 0.2; } });
    if (stars() !== POL.lastStars) { POL.lastStars = stars(); renderShop(); }
}
function busted() {
    const st = Math.max(1, stars()), fine = Math.min(S.coins, 40 * st * st);
    S.coins -= fine; S.stats.busted++;
    const lost = job && job.shady;
    loseCargo();
    policeClear();
    P.vx = P.vz = P.w = 0;
    bigText("Zatrzymany", "Mandat: " + fine + " " + coinsWord(fine) + (lost ? " · ładunek przepadł" : ""), 3200);
    save(); renderShop();
}

// ---------- HUD ----------
let lastWanted = "";
function hudWanted() {
    const st = stars(), flash = st > 0 && POL.unseen > 5 + 3 * st, hidden = st > 0 && !POL.seen && !flash;
    const key = st + ":" + flash + ":" + hidden + ":" + Math.round(POL.bustT * 10);
    if (key === lastWanted) return;
    lastWanted = key;
    const el = $("hWanted");
    el.hidden = st === 0;
    el.classList.toggle("is-flash", flash);
    el.classList.toggle("is-hidden", hidden);
    el.querySelectorAll("i").forEach((s, i) => s.classList.toggle("on", i < st));
    const b = $("hBust");
    b.hidden = POL.bustT <= 0.05;
    $("hBustBar").style.width = Math.min(100, POL.bustT / 3 * 100) + "%";
    $("hWantedNote").textContent = flash ? "gubisz ich…" : hidden ? "nie widzą cię" : st ? "pościg" : "";
}
