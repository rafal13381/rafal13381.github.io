// Autostrada — komunikaty, HUD, podpowiedzi kontekstowe, minimapa, kamera i synchronizacja sceny.

// ---------- komunikaty ----------
let msgTimer, coinBurst = 0;
function message(text, kind) {
    const el = $("msg");
    el.textContent = text;
    el.className = "hud-msg show" + (kind ? " " + kind : "");
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => { el.className = "hud-msg" + (kind ? " " + kind : ""); coinBurst = 0; }, 1600);
}
function coinGain(n) { coinBurst += n; message("+" + coinBurst + " " + coinsWord(coinBurst), "good"); }
// duży napis na środku (odliczanie, wynik)
let bigTimer;
function bigText(text, sub, ms) {
    const el = $("hBig");
    el.textContent = "";
    el.append(Object.assign(document.createElement("b"), { textContent: text }));
    if (sub) el.append(Object.assign(document.createElement("span"), { textContent: sub }));
    el.hidden = false;
    el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
    clearTimeout(bigTimer);
    if (ms) bigTimer = setTimeout(() => { el.hidden = true; }, ms);
}

// ---------- HUD ----------
const shown = {};
function setText(id, v) { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } }
function hud() {
    const st = cs(), car = EC || carSpec(), fuelPct = st.fuel / car.tank * 100;
    setText("hCoins", fmt(S.coins));
    setText("hSpeed", String(Math.round(Math.abs(P.speed) * KMH)));
    $("hFuelBar").style.width = fuelPct + "%";
    $("hFuelBar").classList.toggle("is-low", fuelPct < 20);
    $("hDmgBar").style.width = st.dmg + "%";
    setText("sCoins", fmt(S.coins));
    setText("sFuel", Math.round(st.fuel) + " / " + car.tank);
    setText("sDmg", String(Math.round(st.dmg)));
    setText("sKm", S.km.toFixed(1).replace(".", ","));
    setText("sJobs", String(S.jobs));
    hudWanted();   // policja.js
}

// ---------- podpowiedzi kontekstowe ----------
let promptKey = "";
function setPrompt(key, text, actions) {
    const el = $("prompt");
    if (!key) { if (!el.hidden) { el.hidden = true; promptKey = ""; } return true; }
    if (key === promptKey) return true;
    promptKey = key;
    el.textContent = "";
    const p = document.createElement("p");
    if (Array.isArray(text)) { p.append(Object.assign(document.createElement("b"), { textContent: text[0] })); if (text[1]) p.append(Object.assign(document.createElement("span"), { textContent: text[1] })); }
    else p.textContent = text;
    el.appendChild(p);
    actions.forEach((a, i) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "btn btn-sm " + (i ? "btn-secondary" : "btn-primary"); b.disabled = !!a.disabled;
        b.textContent = a.label;
        if (!i) b.appendChild(Object.assign(document.createElement("kbd"), { textContent: "E" }));
        b.addEventListener("click", () => { a.run(); promptKey = ""; save(); renderShop(); });
        el.appendChild(b);
    });
    el.hidden = false;
    return true;
}
function nearestStation() { return stations.reduce((a, b) => (Math.hypot(a.x - P.x, a.z - P.z) < Math.hypot(b.x - P.x, b.z - P.z) ? a : b)); }
function brokenPrompt() {
    const st = cs(); if (st.dmg < 100) return false;
    const price = Math.min(40, S.coins);
    return setPrompt("broken" + price, "Auto jest rozbite.", [{ label: price ? "Holowanie do stacji (" + price + " monet)" : "Holowanie do stacji (za darmo)", run: () => {
        S.coins -= price; raceAbort("Auto rozbite — wyścig przerwany");
        placeAtSite(nearestStation()); st.dmg = 50; st.fuel = Math.max(st.fuel, 8);
        message("Odholowano na stację");
    } }]);
}
function stationPrompt(slow) {
    const s = inStation(P.x, P.z); if (!s || !slow) return false;
    const st = cs(), car = EC, needFuel = Math.max(0, car.tank - st.fuel), needDmg = st.dmg;
    const fuelCost = Math.min(Math.ceil(needFuel * FUEL_PRICE), S.coins), dmgCost = Math.min(Math.ceil(needDmg * REPAIR_PRICE), S.coins);
    const acts = [];
    if (needFuel >= 0.5) acts.push({ label: "Zatankuj (" + fuelCost + " monet)", disabled: !fuelCost, run: () => {
        const l = Math.min(needFuel, fuelCost / FUEL_PRICE);
        st.fuel = Math.min(car.tank, st.fuel + l); S.coins -= fuelCost;
        message(st.fuel >= car.tank - 0.5 ? "Bak pełny" : "Zatankowano " + Math.round(l) + " L", "good");
    } });
    if (needDmg >= 0.5) acts.push({ label: "Napraw (" + dmgCost + " monet)", disabled: !dmgCost, run: () => {
        st.dmg = Math.max(0, st.dmg - dmgCost / REPAIR_PRICE); S.coins -= dmgCost;
        message(st.dmg <= 0 ? "Auto jak nowe" : "Naprawiono część usterek", "good");
    } });
    if (acts.length) return setPrompt("station" + fuelCost + "/" + dmgCost, "Stacja paliw", acts);
    return setPrompt("stationfull", "Bak pełny, auto sprawne.", []);
}
function emptyPrompt(slow) {
    const st = cs(); if (st.fuel > 0 || !slow) return false;
    const paid = S.coins >= 25;
    return setPrompt("empty" + paid, "Brak paliwa.", [{ label: paid ? "Pomoc drogowa: +15 L (25 monet)" : "Pomoc drogowa: +8 L (za darmo)", run: () => {
        if (paid) { S.coins -= 25; st.fuel = 15; } else st.fuel = 8;
        message("Pomoc drogowa dowiozła paliwo", "good");
    } }]);
}
function updatePrompt() {
    const slow = Math.abs(P.speed) < 3;
    if (brokenPrompt()) return;
    if (racePrompt(slow)) return;          // wyscigi.js
    if (stationPrompt(slow)) return;
    if (workshopPrompt(slow)) return;      // warsztat.js
    if (garagePrompt(slow)) return;        // garaze.js
    if (zonePrompt(slow)) return;          // drift.js
    if (emptyPrompt(slow)) return;
    setPrompt("");
}

// ---------- minimapa ----------
const mini = $("mini"), mctx = mini.getContext("2d");
let miniBg = null;
const MINI_PAD = 30;
function buildMinimap(M) {
    const size = 320; miniBg = document.createElement("canvas"); miniBg.width = miniBg.height = size;
    const g = miniBg.getContext("2d"), k = size / (WORLD + MINI_PAD * 2), X = (x) => (x + MINI_PAD) * k;
    g.fillStyle = M.night ? "#101119" : "#1E2330"; g.fillRect(0, 0, size, size);
    g.lineCap = "round"; g.lineJoin = "round";
    G.rivers.forEach((r) => { g.strokeStyle = M.night ? "#1E3A6B" : "#2F5D86"; g.lineWidth = Math.max(2, r.half * 2 * k); g.beginPath(); r.pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), X(p[1])) : g.moveTo(X(p[0]), X(p[1])))); g.stroke(); });
    zones.filter((zn) => zn.kind === "plac").forEach((zn) => { const f = zn.f; g.save(); g.translate(X(f.x), X(f.z)); g.rotate(-f.rot); g.fillStyle = "rgba(181,75,255,.45)"; g.fillRect(-f.hw * k, -f.hd * k, f.hw * 2 * k, f.hd * 2 * k); g.restore(); });
    const road = M.night ? "#4A4F6A" : "#8B93A3";
    ["local", "street", "avenue", "highway"].forEach((kind) => {
        g.strokeStyle = kind === "highway" ? (M.night ? "#7C84B0" : "#C2C8D2") : road;
        G.edges.filter((e) => e.kind === kind).forEach((e) => {
            g.lineWidth = Math.max(kind === "local" ? 1.4 : 2, e.half * 2 * k);
            g.beginPath(); for (let i = 0; i < e.path.n; i++) (i ? g.lineTo(X(e.path.x[i]), X(e.path.z[i])) : g.moveTo(X(e.path.x[i]), X(e.path.z[i]))); g.stroke();
        });
    });
    zones.filter((zn) => zn.kind === "odcinek").forEach((zn) => {
        const e = zn.e; g.strokeStyle = "#B54BFF"; g.lineWidth = Math.max(2.5, e.half * 2 * k);
        g.beginPath(); for (let s = zn.s0; s <= zn.s1; s += 4) { const o = pathAt(e.path, s, {}); (s === zn.s0 ? g.moveTo(X(o.x), X(o.z)) : g.lineTo(X(o.x), X(o.z))); } g.stroke();
    });
    G.nodes.filter((n) => n.kind === "round").forEach((n) => { g.strokeStyle = road; g.lineWidth = Math.max(2, (n.R1 - n.R0) * k); g.beginPath(); g.arc(X(n.x), X(n.z), (n.R0 + n.R1) / 2 * k, 0, Math.PI * 2); g.stroke(); });
}
function miniIcon(c, kind, x, y, u, extra) {
    c.save(); c.translate(x, y);
    c.lineWidth = u; c.strokeStyle = "#0B0C10";
    if (kind === "station") { c.fillStyle = "#34C759"; c.beginPath(); c.arc(0, 0, 4 * u, 0, Math.PI * 2); c.fill(); c.stroke(); }
    else if (kind === "workshop") { c.fillStyle = "#F5A524"; c.fillRect(-4 * u, -4 * u, 8 * u, 8 * u); c.strokeRect(-4 * u, -4 * u, 8 * u, 8 * u); c.fillStyle = "#0B0C10"; c.fillRect(-0.8 * u, -2.8 * u, 1.6 * u, 5.6 * u); }
    else if (kind === "garage") { const own = extra; c.fillStyle = own ? "#3EA6FF" : "rgba(62,166,255,.15)"; c.strokeStyle = own ? "#0B0C10" : "#3EA6FF"; c.beginPath(); c.moveTo(0, -5 * u); c.lineTo(4.5 * u, -1 * u); c.lineTo(4.5 * u, 4 * u); c.lineTo(-4.5 * u, 4 * u); c.lineTo(-4.5 * u, -1 * u); c.closePath(); c.fill(); c.stroke(); }
    else if (kind === "race") { c.fillStyle = "#FFFFFF"; c.fillRect(-4 * u, -4 * u, 8 * u, 8 * u); c.fillStyle = "#0B0C10"; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) c.fillRect(-4 * u + i * 4 * u, -4 * u + j * 4 * u, 4 * u, 4 * u); c.strokeRect(-4 * u, -4 * u, 8 * u, 8 * u); }
    else if (kind === "zone") { c.fillStyle = "#B54BFF"; c.beginPath(); c.moveTo(0, -5 * u); c.lineTo(5 * u, 0); c.lineTo(0, 5 * u); c.lineTo(-5 * u, 0); c.closePath(); c.fill(); c.stroke(); if (extra) { c.fillStyle = extra; c.beginPath(); c.arc(0, 0, 1.8 * u, 0, Math.PI * 2); c.fill(); } }
    else if (kind === "target") { c.fillStyle = extra || "#FFD54A"; c.beginPath(); c.arc(0, 0, 5 * u, 0, Math.PI * 2); c.fill(); c.stroke(); }
    else if (kind === "police") { c.fillStyle = extra ? "#FF3040" : "#3070FF"; c.beginPath(); c.arc(0, 0, 3.4 * u, 0, Math.PI * 2); c.fill(); c.stroke(); }
    else if (kind === "rival") { c.fillStyle = "#FFD54A"; c.beginPath(); c.arc(0, 0, 3 * u, 0, Math.PI * 2); c.fill(); c.stroke(); }
    c.restore();
}
function drawMinimap() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), px = Math.round(mini.clientWidth * dpr);
    if (!px || !miniBg) return;
    if (mini.width !== px) mini.width = mini.height = px;
    const k = px / (WORLD + MINI_PAD * 2), u = px / 150, X = (x) => (x + MINI_PAD) * k;
    mctx.drawImage(miniBg, 0, 0, px, px);
    mctx.fillStyle = "rgba(255,255,255,.55)";
    traffic.forEach((t) => { if (!t.hidden && !t.removed) mctx.fillRect(X(t.x) - u * 0.8, X(t.z) - u * 0.8, 1.6 * u, 1.6 * u); });
    stations.forEach((s) => miniIcon(mctx, "station", X(s.x), X(s.z), u));
    workshops.forEach((w) => miniIcon(mctx, "workshop", X(w.x), X(w.z), u));
    garageSites.forEach((g) => miniIcon(mctx, "garage", X(g.x), X(g.z), u, S.garages.includes(g.id)));
    if (!raceActive()) races.forEach((r) => miniIcon(mctx, "race", X(r.start.x), X(r.start.z), u));
    zones.forEach((zn) => { const rec = S.drift[zn.id]; miniIcon(mctx, "zone", X(zn.x), X(zn.z), u, rec && rec.medal ? ["", "#CD7F32", "#C0C0C0", "#FFD700"][rec.medal] : ""); });
    drawRaceMini(mctx, X, u);      // wyscigi.js
    if (job) miniIcon(mctx, "target", X(job.x), X(job.z), u, job.shady ? "#FF5C7A" : "#FFD54A");
    if (waypoint && !job) miniIcon(mctx, "target", X(waypoint.x), X(waypoint.z), u, "#7AE7FF");
    const flash = Math.floor(performance.now() / 250) % 2 === 0;
    policeUnits().forEach((p) => { if (p.chasing) miniIcon(mctx, "police", X(p.x), X(p.z), u, flash); });
    // gracz jako strzałka w kierunku jazdy (oś y minimapy = oś z świata)
    mctx.save();
    mctx.translate(X(P.x), X(P.z)); mctx.rotate(Math.PI - P.h);
    mctx.fillStyle = "#FFFFFF"; mctx.strokeStyle = "#0A6CFF"; mctx.lineWidth = 1.5 * u;
    const a = 6 * u;
    mctx.beginPath(); mctx.moveTo(0, -a); mctx.lineTo(a * 0.7, a * 0.8); mctx.lineTo(0, a * 0.4); mctx.lineTo(-a * 0.7, a * 0.8); mctx.closePath(); mctx.fill(); mctx.stroke();
    mctx.restore();
}

// ---------- kamera ----------
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
const CAMS = [[8.5, 3.6, 0.8], [14, 6.5, 1.2], [3.4, 1.9, 0.4]]; // za autem, wysoko, nisko
let camYaw = 0;
function updateCamera(dt, snap) {
    // w poślizgu kamera podąża za kierunkiem ruchu, nie za maską — widać kąt driftu
    const v = Math.hypot(P.vx, P.vz), velYaw = Math.atan2(P.vx, P.vz);
    const goal = v > 4 && P.speed > 0 ? P.h + wrapAngle(velYaw - P.h) * 0.55 : P.h;
    camYaw = snap ? goal : camYaw + wrapAngle(goal - camYaw) * Math.min(1, dt * 5);
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw), [back, height, lookUp] = CAMS[camMode];
    const tx = P.x - fx * back, tz = P.z - fz * back, ty = height + carSpec().shape.roof * 0.35;
    const s = snap ? 1 : Math.min(1, dt * 6);
    camPos.set(camPos.x + (tx - camPos.x) * s, camPos.y + (ty - camPos.y) * s, camPos.z + (tz - camPos.z) * s);
    camera.position.copy(camPos);
    if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 1.5); }
    camLook.set(P.x + Math.sin(P.h) * 6, lookUp + 1, P.z + Math.cos(P.h) * 6);
    camera.lookAt(camLook);
    const fov = 62 + clamp(Math.abs(P.speed) * 0.22, 0, 14); // szersze pole widzenia = odczucie prędkości
    if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * Math.min(1, (dt || 1) * 3); camera.updateProjectionMatrix(); }
}

function syncScene(dt) {
    const m = P.mesh;
    m.position.set(P.x, 0, P.z);
    m.rotation.y = P.h;
    const body = m.userData.body;
    body.rotation.z = -P.w * clamp(Math.abs(P.speed) / 25, 0, 1) * 0.03; // przechył na zakręcie
    body.rotation.x = clamp(-P.ax * 0.004, -0.03, 0.03);                  // nurkowanie przy hamowaniu
    m.userData.wheels.forEach((w) => {
        w.spinner.rotation.x += (keys.hand && w.front === false ? 0 : P.speed) * dt / m.userData.WR;
        if (w.front) w.holder.rotation.y = -P.steer * EC.steer * 0.9;
    });
    m.userData.tail.emissiveIntensity = keys.brake ? 2.2 : 0.6;
    if (m.userData.neon) m.userData.neon.userData.glow.material.opacity = 0.6 + Math.sin(performance.now() / 400) * 0.12;
    if (P.light) {
        P.light.position.set(P.x + Math.sin(P.h) * 1.5, 1.4, P.z + Math.cos(P.h) * 1.5);
        P.light.target.position.set(P.x + Math.sin(P.h) * 20, 0, P.z + Math.cos(P.h) * 20);
    }
    sun.position.set(P.x + 40, 90, P.z + 25); // cień podąża za autem
    sun.target.position.set(P.x, 0, P.z);
    if (snow) {
        snow.position.set(camera.position.x, 0, camera.position.z);
        const a = snow.geometry.attributes.position;
        for (let k = 0; k < a.count; k++) { let y = a.getY(k) - dt * 6; if (y < 0) y += 50; a.setY(k, y); }
        a.needsUpdate = true;
    }
}
