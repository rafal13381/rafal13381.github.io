// Autostrada — gracz i fizyka: model rowerowy z osobną przyczepnością osi, napędem fwd/rwd/awd, transferem obciążenia,
// okręgiem tarcia (gaz w aucie RWD zabiera przyczepność tyłu) i stałym krokiem 1/120 s.

const PHYS_DT = 1 / 120;
const GRAV = 9.81;
// w — prędkość kątowa (dodatnia = skręt w prawo, czyli h maleje); slip — kąt poślizgu (rad); flat — przebite opony (s)
const P = { x: 0, z: 0, h: 0, vx: 0, vz: 0, w: 0, steer: 0, speed: 0, slip: 0, ax: 0, flat: 0, mesh: null, light: null, rearSlide: 0 };
let EC = null;            // efektywne parametry bieżącego auta (effSpec), odświeżane po tuningu i zmianie auta
let camMode = 0, shake = 0, inputLock = false, lastEmpty = false;
function refreshCar() { EC = effSpec(S.car); if (CHEAT.speed !== 1) { EC.vmax *= CHEAT.speed; EC.accel *= CHEAT.speed; } }

function placePlayerMesh() {
    if (P.mesh) { scene.remove(P.mesh); disposeCar(P.mesh); }
    refreshCar();
    const look = Object.assign({}, lookOf(S.car), visualTune(S.car));
    P.mesh = buildCar(carSpec(), look);
    scene.add(P.mesh);
    if (P.light) { scene.remove(P.light, P.light.target); P.light = null; }
    if (mapSpec().night) { // reflektory na nocnej mapie
        P.light = new THREE.SpotLight(0xFFF1D0, 90, 70, 0.55, 0.5, 1.2);
        scene.add(P.light, P.light.target);
    }
}
function visualTune(id) { const t = tuneOf(id); return { spoiler: t.spoiler || 0, rims: t.rims || 0, low: t.low || 0, neon: t.neon || 0 }; }

// ustawienie na pasie: krawędź e, kierunek zgodny z kątem h (jeśli podany)
function placeOnLane(e, s, preferH) {
    const lf = lanePath(e, true, 0), lb = lanePath(e, false, 0);
    let lane = lf;
    if (preferH != null) { const o = pathAt(lf, clamp(s, 0, lf.len), {}); if (Math.cos(Math.atan2(o.tx, o.tz) - preferH) < 0) lane = lb; }
    const ls = lane === lf ? clamp(s - (e.path.len - lf.len) / 2, 1, lf.len - 1) : clamp(e.path.len - s - (e.path.len - lb.len) / 2, 1, lb.len - 1);
    const o = pathAt(lane, ls, {});
    P.x = o.x; P.z = o.z; P.h = Math.atan2(o.tx, o.tz);
    P.vx = P.vz = P.w = 0; P.steer = 0; P.speed = 0; P.slip = 0;
}
function placeAtSite(site) { // przed wjazdem stacji/garażu, przodem do drogi
    const f = site.f, p = lotPoint(f, 0, 0);
    P.x = site.x; P.z = site.z; P.h = f.rot; P.vx = P.vz = P.w = 0; P.steer = 0; P.speed = 0;
    if (!isFinite(p.x)) placeOnLane(G.edges[0], 20);
}
function loadPosition() {
    const s = S.pos[S.map];
    if (s && isFinite(s.x) && Math.abs(s.x) < WORLD + 100) { P.x = s.x; P.z = s.z; P.h = s.h; P.vx = P.vz = P.w = 0; P.steer = 0; P.speed = 0; return; }
    if (stations[0]) placeAtSite(stations[0]); else placeOnLane(G.edges[0], 20);
}
function storePosition() { S.pos[S.map] = { x: +P.x.toFixed(1), z: +P.z.toFixed(1), h: +P.h.toFixed(3) }; }

function pavedAt(x, z) {
    if (onRoad(x, z)) return true;
    for (const f of lots) if (f.pad && Math.abs((x - f.x) * Math.cos(f.rot) - (z - f.z) * Math.sin(f.rot)) < f.hw && Math.abs((x - f.x) * Math.sin(f.rot) + (z - f.z) * Math.cos(f.rot)) < f.hd && Math.hypot(x - f.x, z - f.z) < 60) return true;
    return false;
}

// jeden krok fizyki
function physStep(dt) {
    const car = EC, M = mapSpec(), st = cs();
    const broken = st.dmg >= 100, empty = st.fuel <= 0;
    const fx = Math.sin(P.h), fz = Math.cos(P.h), rx = -Math.cos(P.h), rz = Math.sin(P.h);
    let vf = P.vx * fx + P.vz * fz, vl = P.vx * rx + P.vz * rz;
    const paved = pavedAt(P.x, P.z), rough = !paved && !car.offroad;
    const surf = M.friction * (rough ? 0.72 : !paved ? 0.95 : 1) * (P.flat > 0 ? 0.7 : 1);
    const vmax = car.vmax / KMH * (rough ? 0.5 : 1) * (broken ? 0 : 1) * (st.dmg > 70 ? 0.8 : 1);

    // kierownica: szybciej przy małej prędkości, kontra w poślizgu jest pełna
    const input = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), sp = Math.abs(vf);
    P.steer += (input - P.steer) * Math.min(1, dt * (input ? 7 : 9));
    const counter = Math.sign(P.steer) !== Math.sign(P.w) && Math.abs(P.slip) > 0.15;
    const delta = P.steer * car.steer * Math.sqrt(car.handling) / (1 + sp / (counter ? 60 : car.drift ? 36 : 24));

    // siły wzdłużne na osiach
    const wb = car.wb, a = wb * 0.5, b = wb * 0.5;
    const loadF = clamp(0.5 - P.ax * 0.03, 0.28, 0.72), loadR = 1 - loadF;
    const muF = car.gripF * surf, muR = car.gripR * surf * (keys.hand ? 0.8 : 1);
    const capF = muF * GRAV * loadF, capR = muR * GRAV * loadR; // przyczepność osi na jednostkę masy
    const gas = keys.gas && !empty && !broken && !inputLock;
    let drive = 0, brakeF = 0, brakeR = 0;
    const drag = (v) => v * (0.02 + (rough ? 0.9 : 0)) + v * Math.abs(v) * 0.0006;
    // silnik pokrywa opory aż do prędkości maksymalnej, więc auto ją osiąga
    if (gas) drive = vf < -0.5 ? car.brake : vf < vmax ? car.accel * Math.max(0, 1 - Math.pow(Math.max(0, vf) / vmax, 4)) * (rough ? 0.7 : 1) + drag(Math.max(0, vf)) * 0.98 : 0;
    if (keys.brake && !inputLock) {
        if (vf > 0.5) { const bf = car.brake * M.friction; brakeF = bf * 0.62; brakeR = bf * 0.38; }
        else if (!broken && vf > -8) drive = -4.5;
    }
    if (inputLock) { brakeF = brakeR = 30; }
    const dr = car.drive === "rwd" ? 1 : car.drive === "fwd" ? 0 : 0.55;
    let FxF = drive * (1 - dr) - Math.sign(vf) * Math.min(brakeF, Math.abs(vf) / dt * 0.5);
    let FxR = drive * dr - Math.sign(vf) * Math.min(brakeR, Math.abs(vf) / dt * 0.5);
    if (keys.hand && Math.abs(vf) > 0.5) FxR = -Math.sign(vf) * capR * 0.9; // zablokowane tylne koła

    // siły boczne: kąt poślizgu osi, nasycenie, okrąg tarcia
    let FyF = 0, FyR = 0;
    const kin = clamp((sp - 1.5) / 2.5, 0, 1); // poniżej ~2 m/s model kinematyczny (stabilny przy postoju i cofaniu)
    if (kin > 0) {
        const vfa = Math.max(sp, 0.5), dir = vf >= 0 ? 1 : -1;
        const alphaF = Math.atan2(vl + P.w * a, vfa) - delta * dir, alphaR = Math.atan2(vl - P.w * b, vfa);
        const curve = (al) => Math.tanh(al / 0.11) * (1 - 0.18 * clamp((Math.abs(al) - 0.25) / 0.7, 0, 1));
        FyF = -capF * curve(alphaF); FyR = -capR * curve(alphaR);
        // okrąg tarcia: suma sił na osi nie przekracza przyczepności
        let m = Math.hypot(FxF, FyF); if (m > capF) { FxF *= capF / m; FyF *= capF / m; }
        m = Math.hypot(FxR, FyR); if (m > capR) { FxR *= capR / m; FyR *= capR / m; }
        P.rearSlide = Math.abs(alphaR);
    }
    const cd = Math.cos(delta), sd = Math.sin(delta);
    let Fx = FxF * cd - FyF * sd + FxR, Fy = FyF * cd + FxF * sd + FyR;
    // opory: toczenie, powietrze, teren, hamowanie silnikiem
    Fx -= drag(vf) + Math.sign(vf) * Math.min(Math.abs(vf) / dt, 0.12);
    if (!gas && !keys.brake) Fx -= Math.sign(vf) * Math.min(Math.abs(vf) / dt, 1.1);
    if (vf > vmax) Fx -= (vf - vmax) * 2;

    // obrót
    let wDyn = P.w + ((a * (FyF * cd + FxF * sd) - b * FyR) / (a * b * 1.05)) * dt;
    wDyn *= 1 - Math.min(1, 0.4 * dt); // tłumienie
    const wKin = vf * Math.tan(delta) / wb;
    P.w = kin < 1 ? lerp(wKin, wDyn, kin) : wDyn;
    // przyspieszenie w świecie
    P.vx += (Fx * fx + Fy * rx) * dt; P.vz += (Fx * fz + Fy * rz) * dt;
    if (kin < 1) { // przy postoju boczny ruch gaśnie
        const vl2 = P.vx * rx + P.vz * rz, k = (1 - kin) * Math.min(1, dt * 10);
        P.vx -= rx * vl2 * k; P.vz -= rz * vl2 * k;
    }
    P.h -= P.w * dt;
    P.ax = P.ax + (Fx - P.ax) * Math.min(1, dt * 8);
    P.x += P.vx * dt; P.z += P.vz * dt;
}

function updatePlayer(dt) {
    const car = EC, st = cs(), ox = P.x, oz = P.z;
    if (P.flat > 0) P.flat -= dt;
    // stały krok fizyki niezależny od liczby klatek
    P.acc = (P.acc || 0) + dt;
    let n = 0;
    while (P.acc >= PHYS_DT - 1e-7 && n < 16) { physStep(PHYS_DT); collide(); P.acc -= PHYS_DT; n++; }
    if (n >= 16) P.acc = 0;
    const lim = 60; // granica świata
    if (P.x < -lim || P.x > WORLD + lim || P.z < -lim || P.z > WORLD + lim) {
        P.x = clamp(P.x, -lim, WORLD + lim); P.z = clamp(P.z, -lim, WORLD + lim); P.vx *= -0.3; P.vz *= -0.3;
        message("Dalej nic nie ma — zawróć", "bad");
    }
    const moved = Math.hypot(P.x - ox, P.z - oz);
    if (moved > 0) {
        if (!CHEAT.fuel) st.fuel = Math.max(0, st.fuel - car.cons * moved / 1000 * (keys.gas ? 1 : 0.35));
        S.km += moved / 1000;
    }
    const empty = st.fuel <= 0;
    if (empty && !lastEmpty) message("Skończyło się paliwo!", "bad");
    lastEmpty = empty;
    const fx = Math.sin(P.h), fz = Math.cos(P.h);
    P.speed = P.vx * fx + P.vz * fz;
    const v = Math.hypot(P.vx, P.vz);
    P.slip = v > 3 ? wrapAngle(Math.atan2(P.vx, P.vz) - P.h) : 0;
    if (P.speed < -0.5) P.slip = 0;
}

function hit(impact, what) {
    if (impact < 2.5) return;
    const st = cs();
    if (!CHEAT.god) st.dmg = Math.min(100, st.dmg + impact * 2.2 / EC.dur);
    if (!reduceMotion.matches) shake = Math.min(0.6, impact * 0.04);
    if (navigator.vibrate && impact > 6) navigator.vibrate(40);
    if (st.dmg >= 100) message("Auto rozbite!", "bad");
    driftHit(impact);                   // drift.js
    if (what && what.police) policeRammed(what);  // policja.js
}
// dwa koła kolizyjne wzdłuż auta (przód i tył)
function carCircles(x, z, h, s, out) {
    const r = s.W / 2 + 0.05, off = Math.max(0, s.L / 2 - r) * 0.92, fx = Math.sin(h), fz = Math.cos(h);
    out[0] = x + fx * off; out[1] = z + fz * off; out[2] = x - fx * off; out[3] = z - fz * off; out[4] = r; out[5] = off;
    return out;
}
const _cc = [0, 0, 0, 0, 0, 0], _oc = [0, 0, 0, 0, 0, 0];
function collide() {
    const s = carSpec().shape;
    let impact = 0, hitWhat = null;
    for (let k = 0; k < 2; k++) {
        carCircles(P.x, P.z, P.h, s, _cc);
        const cx = _cc[k * 2], cz = _cc[k * 2 + 1], r = _cc[4], lever = k ? -_cc[5] : _cc[5];
        forColliders(cx, cz, r + 1, (c) => {
            const hres = circleVs(c, cx, cz, r);
            if (!hres) return;
            if (c.cone) { if (!c.down) coneHit(c); return; }    // pachołki: lekkie, przewracają się (drift.js)
            P.x += hres.nx * hres.pen; P.z += hres.nz * hres.pen;
            const vn = P.vx * hres.nx + P.vz * hres.nz;
            if (vn < 0) {
                P.vx -= 1.3 * vn * hres.nx; P.vz -= 1.3 * vn * hres.nz;
                P.vx *= 0.92; P.vz *= 0.92;
                const rgt = hres.nx * -Math.cos(P.h) + hres.nz * Math.sin(P.h);
                P.w += lever * rgt * -vn * 0.12;
                if (-vn > impact) { impact = -vn; hitWhat = null; }
            }
        });
    }
    // inne pojazdy: ruch, rywale, policja
    forEachVehicle((o) => {
        if (o.x == null || o.hidden) return;
        if (Math.abs(o.x - P.x) > 12 || Math.abs(o.z - P.z) > 12) return;
        carCircles(o.x, o.z, o.h, o.shape, _oc);
        for (let k = 0; k < 2; k++) {
            carCircles(P.x, P.z, P.h, s, _cc);
            const cx = _cc[k * 2], cz = _cc[k * 2 + 1];
            for (let j = 0; j < 2; j++) {
                const dx = cx - _oc[j * 2], dz = cz - _oc[j * 2 + 1], d = Math.hypot(dx, dz), min = _cc[4] + _oc[4];
                if (d >= min || d < 1e-4) continue;
                const nx = dx / d, nz = dz / d, pen = min - d;
                P.x += nx * pen * 0.6; P.z += nz * pen * 0.6;
                o.x -= nx * pen * 0.4; o.z -= nz * pen * 0.4;
                const ovx = Math.sin(o.h) * (o.v || 0), ovz = Math.cos(o.h) * (o.v || 0);
                const vn = (P.vx - ovx) * nx + (P.vz - ovz) * nz;
                if (vn < 0) {
                    P.vx -= 1.2 * vn * nx; P.vz -= 1.2 * vn * nz;
                    o.v = Math.max(0, (o.v || 0) * 0.6); o.wait = Math.max(o.wait || 0, 1.2); o.bumped = 1;
                    if (-vn + 2 > impact) { impact = -vn + 2; hitWhat = o; }
                }
            }
        }
    });
    if (impact > 0) hit(impact, hitWhat);
}

function toRoad() { // przestaw auto na najbliższy pas, zgodnie z kierunkiem jazdy
    const q = nearestEdge(P.x, P.z);
    placeOnLane(q.e, q.s, P.h);
    message("Wróciłeś na drogę");
}
