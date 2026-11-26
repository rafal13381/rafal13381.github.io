// Autostrada — drift: punkty za kąt, prędkość i czas z mnożnikiem łańcucha, ślady opon, dym, wyzwania w strefach.

const DRIFT_MIN_ANGLE = 12 * Math.PI / 180, DRIFT_MIN_SPEED = 25 / KMH;
const D = { active: false, t: 0, idle: 0, chain: 0, zoneChain: 0, mult: 1 };
let challenge = null;               // { zone, left, score }
const MEDALS = ["", "brąz", "srebro", "złoto"], MEDAL_REWARD = [0, 60, 120, 220];
let fxLow = false;                  // ograniczone efekty przy niskim FPS

function updateDrift(dt) {
    const v = Math.hypot(P.vx, P.vz), ang = Math.abs(P.slip);
    const drifting = ang > DRIFT_MIN_ANGLE && v > DRIFT_MIN_SPEED && P.speed > 0 && cs().dmg < 100;
    const inZone = challenge && challenge.zone.inside(P.x, P.z);
    if (drifting) {
        if (!D.active) { D.active = true; D.t = 0; D.chain = 0; D.zoneChain = 0; }
        D.idle = 0; D.t += dt;
        D.mult = Math.min(5, 1 + Math.floor(D.t / 2));
        const deg = Math.min(ang, 1.2) * 180 / Math.PI;
        const pts = dt * v * (deg - 6) * 0.9 * D.mult;
        D.chain += pts;
        if (inZone) D.zoneChain += pts;
    } else if (D.active) {
        D.idle += dt;
        if (D.idle > 1.5) bankDrift();
    }
    if (challenge) {
        challenge.left -= dt;
        if (challenge.left <= 0) endChallenge();
    }
    hudDrift();
    updateSkids(dt, drifting);
    updateSmoke(dt, drifting);
}
function bankDrift() {
    const pts = Math.round(D.chain);
    D.active = false;
    if (pts < 50) return;
    S.stats.driftBest = Math.max(S.stats.driftBest || 0, pts);
    if (challenge) { challenge.score += Math.round(D.zoneChain); driftFlash("ok", fmt(pts) + " pkt"); }
    else {
        const c = Math.floor(pts / 400);
        if (c > 0) { S.coins += c; driftFlash("ok", "+" + c + " " + coinsWord(c)); }
        else driftFlash("ok", fmt(pts) + " pkt");
    }
    D.chain = D.zoneChain = 0;
}
function driftHit(impact) {
    if (!D.active || impact < 2.5) return;
    D.active = false; D.chain = D.zoneChain = 0;
    driftFlash("lost", "Łańcuch stracony");
}
let flashTimer;
function driftFlash(kind, text) {
    const el = $("hDrift");
    el.dataset.state = kind;
    $("hDriftNote").textContent = text;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { el.dataset.state = ""; }, 1300);
}
function hudDrift() {
    const el = $("hDrift"), show = D.active || challenge || el.dataset.state;
    if (el.hidden !== !show) el.hidden = !show;
    if (!show) return;
    setText("hDriftPts", fmt(challenge && !D.active ? challenge.score : D.chain));
    setText("hDriftMult", D.active ? "×" + D.mult : "");
    if (challenge) {
        const z = challenge.zone, next = z.thresholds.find((t) => t > challenge.score);
        setText("hDriftChal", z.name + " · " + Math.max(0, Math.ceil(challenge.left)) + " s · " + fmt(challenge.score) + " pkt" + (next ? " · cel " + fmt(next) : " · złoto!"));
    } else setText("hDriftChal", "");
}

// ---------- wyzwania w strefach ----------
function zonePrompt() {
    if (challenge || raceActive()) return false;
    const z = zoneAt(P.x, P.z);
    if (!z) return false;
    const rec = S.drift[z.id];
    const sub = rec ? "Najlepszy wynik: " + fmt(rec.best) + " pkt" + (rec.medal ? " · " + MEDALS[rec.medal] : "") : "Progi: " + z.thresholds.map(fmt).join(" / ") + " pkt";
    return setPrompt("zone" + z.id, [z.name, sub], [{ label: "Wyzwanie driftu (" + z.time + " s)", run: () => startChallenge(z) }]);
}
function startChallenge(z) {
    challenge = { zone: z, left: z.time, score: 0 };
    D.active = false; D.chain = D.zoneChain = 0;
    bigText("Drift!", "Brąz " + fmt(z.thresholds[0]) + " · srebro " + fmt(z.thresholds[1]) + " · złoto " + fmt(z.thresholds[2]), 2200);
}
function endChallenge() {
    if (D.active) { challenge.score += Math.round(D.zoneChain); D.active = false; D.chain = D.zoneChain = 0; }
    const c = challenge, z = c.zone; challenge = null;
    const medal = z.thresholds.filter((t) => c.score >= t).length;
    const rec = S.drift[z.id] || { best: 0, medal: 0 };
    const reward = medal > rec.medal ? MEDAL_REWARD[medal] : Math.round(MEDAL_REWARD[medal] / 4);
    S.coins += reward;
    const record = c.score > rec.best;
    S.drift[z.id] = { best: Math.max(rec.best, c.score), medal: Math.max(rec.medal, medal) };
    bigText(medal ? MEDALS[medal][0].toUpperCase() + MEDALS[medal].slice(1) + "!" : "Koniec", fmt(c.score) + " pkt" + (record ? " · rekord strefy" : "") + (reward ? " · +" + reward + " monet" : ""), 3200);
    save(); renderShop();
}
function cancelChallenge() { challenge = null; }

// ---------- pachołki ----------
function coneHit(c) {
    if (c.down) return;
    c.down = true; c.timer = 20;
    if (c.mesh) { m4.compose(p3.set(c.lx, 0.2, c.lz), q4.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), s3.set(1, 1, 1)); c.mesh.setMatrixAt(c.idx, m4); c.mesh.instanceMatrix.needsUpdate = true; }
    if (D.active) { D.chain *= 0.85; D.zoneChain *= 0.85; driftFlash("lost", "Pachołek! −15%"); }
}
function updateCones(dt) {
    zones.forEach((z) => (z.cones || []).forEach((c) => {
        if (!c.down) return;
        c.timer -= dt;
        if (c.timer <= 0 && Math.hypot(P.x - c.x, P.z - c.z) > 8) { c.down = false; m4.compose(p3.set(c.lx, 0.45, c.lz), q4.identity(), s3.set(1, 1, 1)); c.mesh.setMatrixAt(c.idx, m4); c.mesh.instanceMatrix.needsUpdate = true; }
    }));
}

// ---------- ślady opon: bufor pierścieniowy quadów ----------
const SKID_N = 2400;
let skidMesh = null, skidPos = null, skidHead = 0, skidLast = [null, null];
function initSkids() {
    const g = new THREE.BufferGeometry();
    skidPos = new Float32Array(SKID_N * 4 * 3);
    const idx = new Uint32Array(SKID_N * 6);
    for (let i = 0; i < SKID_N; i++) { const v = i * 4; idx.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], i * 6); }
    g.setAttribute("position", new THREE.BufferAttribute(skidPos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    skidMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    skidMesh.frustumCulled = false;
    scene.add(skidMesh);
}
function resetSkids() { if (!skidPos) return; skidPos.fill(0); skidMesh.geometry.attributes.position.needsUpdate = true; skidLast = [null, null]; skidHead = 0; }
function updateSkids(dt, drifting) {
    const v = Math.hypot(P.vx, P.vz);
    const marking = v > 4 && (drifting || (keys.hand && v > 6) || (keys.brake && P.speed > 14) || (P.rearSlide > 0.25 && v > 6));
    const s = carSpec().shape, fx = Math.sin(P.h), fz = Math.cos(P.h), rx = -Math.cos(P.h), rz = Math.sin(P.h);
    for (let k = 0; k < 2; k++) {
        const sd = k ? 1 : -1, x = P.x + fx * s.axR + rx * sd * (s.W / 2 - 0.2), z = P.z + fz * s.axR + rz * sd * (s.W / 2 - 0.2);
        if (!marking) { skidLast[k] = null; continue; }
        const last = skidLast[k];
        if (last && Math.hypot(x - last[0], z - last[1]) < 0.6) continue;
        if (last && Math.hypot(x - last[0], z - last[1]) < 4) {
            const dx = x - last[0], dz = z - last[1], l = Math.hypot(dx, dz), nx = -dz / l * 0.14, nz = dx / l * 0.14, y = 0.055, o = skidHead * 12;
            skidPos.set([last[0] - nx, y, last[1] - nz, last[0] + nx, y, last[1] + nz, x - nx, y, z - nz, x + nx, y, z + nz], o);
            skidHead = (skidHead + 1) % SKID_N;
            skidMesh.geometry.attributes.position.needsUpdate = true;
        }
        skidLast[k] = [x, z];
    }
}

// ---------- dym spod kół ----------
const SMOKE_N = 40;
let smoke = [], smokeTimer = 0;
function initSmoke() {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, "rgba(235,235,240,0.9)"); gr.addColorStop(1, "rgba(235,235,240,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    for (let i = 0; i < SMOKE_N; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
        sp.visible = false; scene.add(sp);
        smoke.push({ sp, life: 0, vy: 0 });
    }
}
function updateSmoke(dt, drifting) {
    smoke.forEach((p) => {
        if (p.life <= 0) return;
        p.life -= dt;
        p.sp.position.y += p.vy * dt;
        const k = 1 - p.life / 1.2;
        p.sp.scale.setScalar(1 + k * 3.5);
        p.sp.material.opacity = Math.max(0, 0.45 * (1 - k));
        if (p.life <= 0) p.sp.visible = false;
    });
    if (!drifting || reduceMotion.matches || fxLow) return;
    smokeTimer -= dt;
    if (smokeTimer > 0) return;
    smokeTimer = 0.06;
    const s = carSpec().shape, fx = Math.sin(P.h), fz = Math.cos(P.h), rx = -Math.cos(P.h), rz = Math.sin(P.h);
    [-1, 1].forEach((sd) => {
        const p = smoke.find((q) => q.life <= 0); if (!p) return;
        p.life = 1.2; p.vy = 0.8 + Math.random() * 0.6;
        p.sp.position.set(P.x + fx * s.axR + rx * sd * (s.W / 2 - 0.2), 0.4, P.z + fz * s.axR + rz * sd * (s.W / 2 - 0.2));
        p.sp.scale.setScalar(1); p.sp.material.opacity = 0.45; p.sp.visible = true;
    });
}
