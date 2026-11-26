// Autostrada — świat mapy: kolizje, dzielnice, działki wzdłuż dróg, budynki, przyroda, stacje, warsztaty, garaże, strefy driftu.

// ---------- kolizje: koło, obrócony prostokąt (obb), odcinek (seg) w siatce haszującej ----------
const CCELL = 32;
let colGrid = new Map(), colStamp = 0;
function addCollider(c) {
    let x0, z0, x1, z1;
    if (c.type === "circle") { x0 = c.x - c.r; x1 = c.x + c.r; z0 = c.z - c.r; z1 = c.z + c.r; }
    else if (c.type === "obb") { c.c = Math.cos(c.rot); c.s = Math.sin(c.rot); const ex = Math.abs(c.hw * c.c) + Math.abs(c.hd * c.s), ez = Math.abs(c.hw * c.s) + Math.abs(c.hd * c.c); x0 = c.x - ex; x1 = c.x + ex; z0 = c.z - ez; z1 = c.z + ez; }
    else { x0 = Math.min(c.x1, c.x2) - c.r; x1 = Math.max(c.x1, c.x2) + c.r; z0 = Math.min(c.z1, c.z2) - c.r; z1 = Math.max(c.z1, c.z2) + c.r; }
    c.st = 0;
    for (let i = Math.floor(x0 / CCELL); i <= Math.floor(x1 / CCELL); i++) for (let j = Math.floor(z0 / CCELL); j <= Math.floor(z1 / CCELL); j++) {
        const k = i * 65536 + j; if (!colGrid.has(k)) colGrid.set(k, []); colGrid.get(k).push(c);
    }
    return c;
}
function removeCollider(c) { colGrid.forEach((list, k) => { const i = list.indexOf(c); if (i >= 0) list.splice(i, 1); }); }
function forColliders(x, z, r, fn) {
    colStamp++;
    for (let i = Math.floor((x - r) / CCELL); i <= Math.floor((x + r) / CCELL); i++) for (let j = Math.floor((z - r) / CCELL); j <= Math.floor((z + r) / CCELL); j++) {
        const list = colGrid.get(i * 65536 + j); if (!list) continue;
        for (const c of list) { if (c.st === colStamp) continue; c.st = colStamp; if (fn(c) === false) return; }
    }
}
// wypchnięcie koła (x, z, r) z przeszkody: { nx, nz, pen } albo null
const _hit = { nx: 0, nz: 0, pen: 0 };
function circleVs(c, x, z, r) {
    if (c.type === "circle") {
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d >= m || d < 1e-6) return null;
        _hit.nx = dx / d; _hit.nz = dz / d; _hit.pen = m - d; return _hit;
    }
    if (c.type === "obb") {
        const dx = x - c.x, dz = z - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
        const cx = clamp(lx, -c.hw, c.hw), cz = clamp(lz, -c.hd, c.hd);
        let ex = lx - cx, ez = lz - cz, d = Math.hypot(ex, ez), nlx, nlz, pen;
        if (d > 1e-6) { if (d >= r) return null; nlx = ex / d; nlz = ez / d; pen = r - d; }
        else { // środek w środku prostokąta: wypchnij najkrótszą drogą
            const px = c.hw - Math.abs(lx), pz = c.hd - Math.abs(lz);
            if (px < pz) { nlx = Math.sign(lx) || 1; nlz = 0; pen = px + r; } else { nlx = 0; nlz = Math.sign(lz) || 1; pen = pz + r; }
        }
        _hit.nx = nlx * c.c + nlz * c.s; _hit.nz = -nlx * c.s + nlz * c.c; _hit.pen = pen; return _hit;
    }
    const q = distToSeg(x, z, c.x1, c.z1, c.x2, c.z2), m = c.r + r;
    if (q.d >= m || q.d < 1e-6) return null;
    const px = c.x1 + (c.x2 - c.x1) * q.t, pz = c.z1 + (c.z2 - c.z1) * q.t;
    _hit.nx = (x - px) / q.d; _hit.nz = (z - pz) / q.d; _hit.pen = m - q.d; return _hit;
}
// czy punkt jest wewnątrz przeszkody (widoczność policji)
function blocked(x, z) { let b = false; forColliders(x, z, 1, (c) => { if (c.type !== "seg" && !c.low && circleVs(c, x, z, 0.05)) { b = true; return false; } }); return b; }

// ---------- tekstury ----------
function windowTexture(night) {
    const c = document.createElement("canvas"); c.width = 64; c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = night ? "#14151C" : "#D9DDE3"; g.fillRect(0, 0, 64, 128);
    for (let y = 6; y < 128; y += 14) for (let x = 5; x < 64; x += 15) {
        const lit = Math.random();
        g.fillStyle = night ? (lit < 0.55 ? ["#FFD27A", "#7AE7FF", "#FF8BD8", "#FFF1C1"][Math.floor(lit * 7) % 4] : "#20222C") : (lit < 0.15 ? "#9FB6CC" : "#5D7189");
        g.fillRect(x, y, 9, 8);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}
function textTexture(lines, bg, fg, w, h) {
    const c = document.createElement("canvas"); c.width = w || 256; c.height = h || 128;
    const g = c.getContext("2d");
    g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
    lines.forEach((l, i) => { g.font = (i ? "500 " : "700 ") + (i ? 26 : 40) + "px system-ui, -apple-system, Segoe UI, sans-serif"; g.fillText(l, c.width / 2, c.height * (lines.length === 1 ? 0.5 : i ? 0.72 : 0.36)); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

// ---------- dzielnice ----------
let districts = [];
const DISTRICT_NAMES = { centrum: "centrum", przedmiescia: "przedmieścia", przemysl: "strefa przemysłowa", park: "park", otwarte: "okolica", wies: "wieś" };
function districtAt(x, z) { let best = districts[0], bd = Infinity; districts.forEach((d) => { const v = dist2(x, z, d.x, d.z); if (v < bd) { bd = v; best = d; } }); return best ? best.type : "otwarte"; }
function buildDistricts(M, R) {
    districts = [];
    const types = []; Object.entries(M.districts).forEach(([t, w]) => { for (let k = 0; k < w; k++) types.push(t); });
    const W = M.size;
    if (M.kind === "city" || M.kind === "neon") districts.push({ x: W / 2, z: W / 2, type: "centrum" });
    G.nodes.filter((n) => n.tag === "village").forEach((n) => districts.push({ x: n.x, z: n.z, type: "wies" }));
    const n = types.length + 2;
    for (let k = 0; k < n; k++) districts.push({ x: 120 + R() * (W - 240), z: 120 + R() * (W - 240), type: types[k % types.length] });
    if (M.kind === "forest" || M.kind === "winter") districts.filter((d) => d.type === "wies").forEach((d) => { d.small = true; });
}

// ---------- działki ----------
let lotGrid = new Map(), lots = [];
function obbOverlap(a, b) { // SAT dla dwóch prostokątów {x,z,hw,hd,rot}
    const axes = [[Math.cos(a.rot), -Math.sin(a.rot)], [Math.sin(a.rot), Math.cos(a.rot)], [Math.cos(b.rot), -Math.sin(b.rot)], [Math.sin(b.rot), Math.cos(b.rot)]];
    const dx = b.x - a.x, dz = b.z - a.z;
    for (const [ax, az] of axes) {
        const ra = a.hw * Math.abs(ax * Math.cos(a.rot) - az * Math.sin(a.rot)) + a.hd * Math.abs(ax * Math.sin(a.rot) + az * Math.cos(a.rot));
        const rb = b.hw * Math.abs(ax * Math.cos(b.rot) - az * Math.sin(b.rot)) + b.hd * Math.abs(ax * Math.sin(b.rot) + az * Math.cos(b.rot));
        if (Math.abs(dx * ax + dz * az) > ra + rb) return false;
    }
    return true;
}
function lotFree(f, roadMargin) {
    const W = WORLD, c = Math.cos(f.rot), s = Math.sin(f.rot);
    const pts = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]];
    for (const [u, v] of pts) {
        const lx = u * f.hw, lz = v * f.hd, x = f.x + lx * c + lz * s, z = f.z - lx * s + lz * c;
        if (x < 15 || z < 15 || x > W - 15 || z > W - 15) return false;
        const q = roadQuery(x, z);
        if (q.e || q.node) { const lim = q.half + (v > 0.5 && roadMargin != null ? roadMargin : 2.5); if (q.d < lim) return false; }
        if (nearWater(x, z, 3)) return false;
    }
    let free = true;
    const r = Math.hypot(f.hw, f.hd);
    for (let i = Math.floor((f.x - r) / 40); i <= Math.floor((f.x + r) / 40) && free; i++) for (let j = Math.floor((f.z - r) / 40); j <= Math.floor((f.z + r) / 40) && free; j++)
        (lotGrid.get(i * 65536 + j) || []).forEach((o) => { if (free && obbOverlap(f, o)) free = false; });
    return free;
}
function takeLot(f) {
    lots.push(f);
    const r = Math.hypot(f.hw, f.hd);
    for (let i = Math.floor((f.x - r) / 40); i <= Math.floor((f.x + r) / 40); i++) for (let j = Math.floor((f.z - r) / 40); j <= Math.floor((f.z + r) / 40); j++) { const k = i * 65536 + j; if (!lotGrid.has(k)) lotGrid.set(k, []); lotGrid.get(k).push(f); }
    return f;
}
// działka przy krawędzi e w odległości s, po stronie sd; front (lokalne +z) zwrócony do drogi
function lotAt(e, s, sd, w, d, setback) {
    const o = pathAt(e.path, s, {}), rx = -o.tz * sd, rz = o.tx * sd, off = e.half + setback + d / 2;
    return { x: o.x + rx * off, z: o.z + rz * off, hw: w / 2, hd: d / 2, rot: Math.atan2(-rx, -rz), e, s, sd,
        road: { x: o.x + rx * (e.half - 2), z: o.z + rz * (e.half - 2) } };
}
// miejsce specjalne (stacja, warsztat, garaż, plac) przy losowej krawędzi — przylega do jezdni
function reserveSite(R, w, d, pref, minDist, others, allowHw) {
    const edges = G.edges.filter((e) => (allowHw || e.kind !== "highway") && e.path.len > w + 40);
    if (!edges.length) return null;
    for (let t = 0; t < 400; t++) {
        const e = edges[Math.floor(R() * edges.length)], A = G.nodes[e.a], B = G.nodes[e.b];
        const s = trimOf(A) + w / 2 + 6 + R() * Math.max(0, e.path.len - trimOf(A) - trimOf(B) - w - 12);
        const f = lotAt(e, s, R() < 0.5 ? -1 : 1, w, d, 0.4);
        if (pref && t < 250 && !pref.includes(districtAt(f.x, f.z))) continue;
        if (others && others.some((o) => Math.hypot(o.x - f.x, o.z - f.z) < (minDist || 150))) continue;
        if (!lotFree(f, -0.2)) continue;
        f.pad = true; // utwardzony plac: jazda bez spowolnienia
        return takeLot(f);
    }
    return null;
}
// punkt w lokalnym układzie działki → świat
function lotPoint(f, lx, lz) { const c = Math.cos(f.rot), s = Math.sin(f.rot); return { x: f.x + lx * c + lz * s, z: f.z - lx * s + lz * c }; }
function placeGroup(g, f) { g.position.set(f.x, 0, f.z); g.rotation.y = f.rot; world.add(g); }
function lotCollider(f, lx, lz, hw, hd, extra) { const p = lotPoint(f, lx, lz); return addCollider(Object.assign({ type: "obb", x: p.x, z: p.z, hw, hd, rot: f.rot }, extra || {})); }

let riverHash = null;
function nearWater(x, z, m) {
    if (!riverHash) return false;
    const list = riverHash.get(Math.floor(x / 40) * 65536 + Math.floor(z / 40));
    if (!list) return false;
    for (const s of list) if (distToSeg(x, z, s[0], s[1], s[2], s[3]).d < s[4] + m) return true;
    return false;
}

// ---------- czyszczenie ----------
function clearWorld() {
    if (!world) return;
    scene.remove(world);
    world.traverse((o) => {
        if (o.geometry && !isCachedWheelGeo(o.geometry)) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (Object.values(MAT).includes(m)) return; if (m.map) m.map.dispose(); m.dispose(); });
    });
    world = null;
}

// ---------- budowa świata ----------
function buildWorld() {
    clearWorld();
    const M = mapSpec(), R = rng(M.seed);
    WORLD = M.size;
    colGrid = new Map(); lotGrid = new Map(); lots = [];
    stations = []; workshops = []; garageSites = []; races = []; zones = []; coins = []; cans = []; traffic = [];
    world = new THREE.Group();
    scene.add(world);

    scene.background = new THREE.Color(M.sky);
    scene.fog = new THREE.Fog(M.fog, M.fogNear, M.fogFar);
    camera.far = M.fogFar + 60; camera.updateProjectionMatrix();
    hemi.color.set(M.night ? 0x6B6FB8 : 0xffffff);
    hemi.groundColor.set(M.night ? 0x111122 : (M.kind === "winter" ? 0xBBC6D2 : 0x445544));
    hemi.intensity = M.night ? 0.55 : 1.15;
    sun.color.set(M.kind === "desert" ? 0xFFD0A0 : (M.night ? 0x8899FF : 0xffffff));
    sun.intensity = 2.4 * M.sun;
    if (envMap) envMap.dispose();
    envMap = buildEnvMap(M); setEnvOnCarMaterials(envMap);

    // sieć dróg
    G = genRoads(M);
    AS.G = G;
    riverHash = new Map();
    G.rivers.forEach((r) => { for (let i = 0; i < r.pts.length - 1; i++) { const s = [r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1], r.half];
        for (let a = Math.floor((Math.min(s[0], s[2]) - 20) / 40); a <= Math.floor((Math.max(s[0], s[2]) + 20) / 40); a++) for (let b = Math.floor((Math.min(s[1], s[3]) - 20) / 40); b <= Math.floor((Math.max(s[1], s[3]) + 20) / 40); b++) { const k = a * 65536 + b; if (!riverHash.has(k)) riverHash.set(k, []); riverHash.get(k).push(s); } } });

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(WORLD + 1600, WORLD + 1600), new THREE.MeshStandardMaterial({ color: M.ground, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(WORLD / 2, 0, WORLD / 2); ground.receiveShadow = true;
    world.add(ground);
    buildRoadMeshes(M, world, (x1, z1, x2, z2, r) => addCollider({ type: "seg", x1, z1, x2, z2, r, low: true }));
    // wyspy rond
    G.nodes.filter((n) => n.kind === "round").forEach((n) => addCollider({ type: "circle", x: n.x, z: n.z, r: n.R0 - 0.3 }));
    buildDistricts(M, R);

    // miejsca specjalne: stacje, warsztaty, garaże, plac do driftu
    for (let k = 0; k < 4; k++) { const f = reserveSite(R, 30, 26, null, 260, stations); if (f) buildStation(f, M); }
    for (let k = 0; k < 2; k++) { const f = reserveSite(R, 30, 30, ["centrum", "przemysl", "przedmiescia", "wies"], 300, stations.concat(workshops)); if (f) buildWorkshop(f, M, k); }
    const gCount = 3 + Math.floor(R() * 3), used = stations.concat(workshops);
    for (let k = 0; k < gCount; k++) { const f = reserveSite(R, 16, 18, null, 160, used.concat(garageSites)); if (f) buildGarage(f, M, k); }
    const plaza = reserveSite(R, 78, 58, ["przemysl", "otwarte", "park"], 200, used.concat(garageSites)) || reserveSite(R, 64, 48, null, 150, used.concat(garageSites), true);
    if (plaza) buildDriftPlaza(plaza, M);
    buildDriftSection(M);

    // zabudowa wzdłuż krawędzi
    const boxes = [], houses = [], halls = [], trees = [], rocks = [];
    G.edges.forEach((e) => {
        if (e.kind === "highway") return;
        const A = G.nodes[e.a], B = G.nodes[e.b];
        [-1, 1].forEach((sd) => {
            let s = trimOf(A) + 6;
            while (s < e.path.len - trimOf(B) - 6) {
                const o = pathAt(e.path, s, {}), dist = districtAt(o.x, o.z);
                let w, d, setback, kind, gap;
                if (dist === "centrum") { w = 14 + R() * 12; d = 14 + R() * 12; setback = 4.5; kind = "box"; gap = 2 + R() * 3; }
                else if (dist === "przedmiescia" || dist === "wies") { w = 9 + R() * 3; d = 8 + R() * 3; setback = 6 + R() * 4; kind = "house"; gap = dist === "wies" ? 6 + R() * 18 : 5 + R() * 6; }
                else if (dist === "przemysl") { w = 24 + R() * 16; d = 18 + R() * 12; setback = 8; kind = "hall"; gap = 6 + R() * 10; }
                else { s += 20 + R() * 30; continue; }
                if (M.kind === "neon" && kind === "box") setback = 4.5;
                const f = lotAt(e, s + w / 2, sd, w, d, setback);
                if (R() < (dist === "wies" ? 0.6 : 0.92) && lotFree(f)) {
                    takeLot(f);
                    if (kind === "box") {
                        const hMax = M.kind === "neon" ? 90 : 55, h = (dist === "centrum" && Math.hypot(f.x - WORLD / 2, f.z - WORLD / 2) < 250 ? 22 : 12) + R() * hMax * (M.kind === "neon" ? 0.9 : 0.6);
                        boxes.push({ f, h });
                        if (h > 30 && R() < 0.5) boxes.push({ f: Object.assign({}, f, { hw: f.hw * 0.65, hd: f.hd * 0.65 }), y0: h, h: 6 + R() * 16 });
                        lotCollider(f, 0, 0, f.hw, f.hd);
                    } else if (kind === "house") {
                        const hf = Object.assign({}, f, { hw: f.hw * 0.8, hd: f.hd * 0.75 }); houses.push({ f: hf, h: 3.2 + R() * 1.6, roof: 2 + R() * 1.4, k: Math.floor(R() * 4) });
                        lotCollider(f, 0, 0, hf.hw, hf.hd);
                        for (let t = 0; t < 2; t++) if (R() < 0.6) { const p = lotPoint(f, (R() - 0.5) * f.hw * 2.2, -f.hd * (0.9 + R() * 0.3)); trees.push({ x: p.x, z: p.z, kind: M.kind === "winter" ? "snowpine" : M.kind === "desert" ? "cactus" : "round", s: 0.7 + R() * 0.4 }); }
                    } else { halls.push({ f, h: 7 + R() * 4 }); lotCollider(f, 0, 0, f.hw, f.hd); }
                }
                s += w + gap;
            }
        });
    });
    // przyroda: rozproszone drzewa, kaktusy, skały
    const cell = 14;
    for (let x = cell / 2; x < WORLD; x += cell) for (let z = cell / 2; z < WORLD; z += cell) {
        const px = x + (R() - 0.5) * cell, pz = z + (R() - 0.5) * cell, dist = districtAt(px, pz), r = R();
        let p = 0, kind = "round";
        if (M.kind === "forest") { p = dist === "otwarte" ? 0.5 : 0.08; kind = R() < 0.5 ? "pine" : "round"; }
        else if (M.kind === "winter") { p = dist === "otwarte" ? 0.45 : 0.08; kind = "snowpine"; }
        else if (M.kind === "desert") { p = dist === "otwarte" ? 0.05 : 0.02; kind = "cactus"; }
        else { p = dist === "park" ? 0.42 : dist === "przedmiescia" ? 0.08 : dist === "otwarte" ? 0.2 : 0.01; }
        if (r > p && !(M.kind === "desert" && r > 0.993)) continue;
        const q = roadQuery(px, pz); if ((q.e || q.node) && q.d < q.half + 3) continue;
        if (nearWater(px, pz, 3)) continue;
        if (!lotFree({ x: px, z: pz, hw: 1.2, hd: 1.2, rot: 0 })) continue;
        if (M.kind === "desert" && r > 0.993) rocks.push({ x: px, z: pz, s: 6 + R() * 9 });
        else trees.push({ x: px, z: pz, kind, s: 0.8 + R() * 0.6 });
    }
    buildBuildings(boxes, houses, halls, M);
    buildTrees(trees, M);
    if (rocks.length) {
        const rock = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: "#B7703F", roughness: 1, flatShading: true }), rocks.length);
        rocks.forEach((r, k) => { m4.compose(p3.set(r.x, r.s * 0.45, r.z), q4.setFromAxisAngle(UP, k), s3.set(r.s, r.s * 0.9, r.s * 0.8)); rock.setMatrixAt(k, m4); addCollider({ type: "circle", x: r.x, z: r.z, r: r.s * 0.85 }); });
        rock.castShadow = true;
        world.add(rock);
    }
    buildLamps(M);

    // monety i kanistry na pasach
    G.edges.forEach((e) => {
        const A = G.nodes[e.a], B = G.nodes[e.b], s0 = trimOf(A) + 10, s1 = e.path.len - trimOf(B) - 10;
        if (s1 - s0 < 30) return;
        if (R() < 0.3) {
            const lane = lanePath(e, R() < 0.5, 0), m = R() * 0.5 + 0.25;
            [-6, 0, 6].forEach((d) => { const o = pathAt(lane, lane.len * m + d, {}); coins.push({ x: o.x, z: o.z, alive: true, timer: 0 }); });
        } else if (R() < 0.07) {
            const lane = lanePath(e, R() < 0.5, 0), o = pathAt(lane, lane.len * 0.5, {});
            cans.push({ x: o.x, z: o.z, alive: true, timer: 0 });
        }
    });
    coinMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.75, 0.75, 0.16, 20), new THREE.MeshStandardMaterial({ color: "#F5C542", metalness: 0.7, roughness: 0.3, emissive: "#6B4E00", emissiveIntensity: M.night ? 0.8 : 0.25 }), Math.max(1, coins.length));
    canMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 1.2, 0.5), new THREE.MeshStandardMaterial({ color: "#E5372E", roughness: 0.5, emissive: "#5A0E0A", emissiveIntensity: M.night ? 0.8 : 0.2 }), Math.max(1, cans.length));
    coinMesh.count = coins.length; canMesh.count = cans.length;
    coinMesh.castShadow = true; canMesh.castShadow = true;
    world.add(coinMesh, canMesh);

    buildRaces(R);              // wyscigi.js
    for (let k = 0; k < M.traffic; k++) spawnTraffic(R);   // ruch.js
    spawnPatrols(R);            // policja.js
    updateTraffic(0);

    // śnieg na mapie zimowej
    snow = null;
    if (M.kind === "winter") {
        const n = 1400, pos = new Float32Array(n * 3);
        for (let k = 0; k < n; k++) { pos[k * 3] = (Math.random() - 0.5) * 140; pos[k * 3 + 1] = Math.random() * 50; pos[k * 3 + 2] = (Math.random() - 0.5) * 140; }
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        const dot = document.createElement("canvas"); dot.width = dot.height = 32;
        const dg = dot.getContext("2d"), grad = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
        grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(1, "rgba(255,255,255,0)");
        dg.fillStyle = grad; dg.fillRect(0, 0, 32, 32);
        snow = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.22, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false }));
        world.add(snow);
    }
    buildMinimap(M);            // hud.js
}

function buildBuildings(boxes, houses, halls, M) {
    const col = new THREE.Color();
    if (boxes.length) {
        const wall = windowTexture(!!M.night);
        const side = new THREE.MeshStandardMaterial({ map: wall, roughness: 0.85, emissive: M.night ? 0xffffff : 0x000000, emissiveMap: M.night ? wall : null, emissiveIntensity: M.night ? 0.9 : 0 });
        const roof = new THREE.MeshStandardMaterial({ color: M.night ? "#191A22" : "#8E949C", roughness: 1 });
        const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), [side, side, roof, roof, side, side], boxes.length);
        const tones = ["#FFFFFF", "#E8E2D6", "#D5DCE6", "#F2D9C9", "#CFD8CF", "#E4E9F2"];
        boxes.forEach((b, k) => {
            m4.compose(p3.set(b.f.x, (b.y0 || 0) + b.h / 2, b.f.z), q4.setFromAxisAngle(UP, b.f.rot), s3.set(b.f.hw * 2, b.h, b.f.hd * 2));
            mesh.setMatrixAt(k, m4);
            mesh.setColorAt(k, col.set(M.night ? "#FFFFFF" : tones[k % tones.length]));
        });
        mesh.castShadow = true; mesh.receiveShadow = true;
        world.add(mesh);
    }
    if (houses.length) {
        const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9 }), houses.length);
        const prism = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]), { depth: 1, bevelEnabled: false });
        prism.translate(0, 0, -0.5);
        const roofs = new THREE.InstancedMesh(prism, new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true }), houses.length);
        const door = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 2.1, 0.1), new THREE.MeshStandardMaterial({ color: "#5B3A24", roughness: 0.8 }), houses.length);
        const wallTones = M.kind === "desert" ? ["#E8C39A", "#D9A877", "#F0D5B0"] : ["#F2EEE6", "#E9DCC7", "#D9E2E8", "#EFE2D2", "#C7D3C0"];
        const roofTones = M.kind === "winter" ? ["#F4F7FA", "#E6EDF2"] : M.kind === "desert" ? ["#B5764A", "#9E6540"] : ["#B8492F", "#7A3B2E", "#4B5563", "#8C5A3C"];
        houses.forEach((hs, k) => {
            const f = hs.f;
            m4.compose(p3.set(f.x, hs.h / 2, f.z), q4.setFromAxisAngle(UP, f.rot), s3.set(f.hw * 2, hs.h, f.hd * 2)); walls.setMatrixAt(k, m4);
            walls.setColorAt(k, col.set(wallTones[k % wallTones.length]));
            m4.compose(p3.set(f.x, hs.h, f.z), q4.setFromAxisAngle(UP, f.rot + (hs.k % 2 ? Math.PI / 2 : 0)), s3.set((hs.k % 2 ? f.hd : f.hw) * 2 + 0.6, hs.roof, (hs.k % 2 ? f.hw : f.hd) * 2 + 0.6)); roofs.setMatrixAt(k, m4);
            roofs.setColorAt(k, col.set(roofTones[k % roofTones.length]));
            const dp = lotPoint(f, 0, f.hd + 0.05); m4.compose(p3.set(dp.x, 1.05, dp.z), q4.setFromAxisAngle(UP, f.rot), s3.set(1, 1, 1)); door.setMatrixAt(k, m4);
        });
        [walls, roofs].forEach((m) => { m.castShadow = true; m.receiveShadow = true; });
        world.add(walls, roofs, door);
    }
    if (halls.length) {
        const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.2 }), halls.length);
        const band = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: M.night ? "#FF4FD8" : "#E5484D", emissive: M.night ? "#FF4FD8" : "#000000", emissiveIntensity: 0.6 }), halls.length);
        const tones = M.night ? ["#2A2D3A", "#252838"] : ["#9AA3AD", "#B9C0C8", "#7E8C99", "#A7B1A0"];
        halls.forEach((hl, k) => {
            const f = hl.f;
            m4.compose(p3.set(f.x, hl.h / 2, f.z), q4.setFromAxisAngle(UP, f.rot), s3.set(f.hw * 2, hl.h, f.hd * 2)); mesh.setMatrixAt(k, m4);
            mesh.setColorAt(k, col.set(tones[k % tones.length]));
            m4.compose(p3.set(f.x, hl.h - 0.6, f.z), q4.setFromAxisAngle(UP, f.rot), s3.set(f.hw * 2 + 0.1, 0.5, f.hd * 2 + 0.1)); band.setMatrixAt(k, m4);
        });
        mesh.castShadow = true; mesh.receiveShadow = true;
        world.add(mesh, band);
    }
}

function buildTrees(list, M) {
    if (!list.length) return;
    const kinds = {
        pine: { trunkH: 2, crown: () => new THREE.ConeGeometry(2.2, 6.5, 8), y: 5.2, color: "#2F6A39" },
        round: { trunkH: 2.6, crown: () => new THREE.IcosahedronGeometry(2.6, 0), y: 4.6, color: M.kind === "city" ? "#4E8B4A" : M.night ? "#2A4A3A" : "#3E7D45" },
        snowpine: { trunkH: 1.8, crown: () => new THREE.ConeGeometry(2.3, 6.8, 8), y: 5, color: "#E6EEF2" },
        cactus: { trunkH: 0, crown: () => new THREE.CylinderGeometry(0.45, 0.55, 4.5, 8), y: 2.25, color: "#4F8A3C" }
    };
    const trunk = list.filter((t) => kinds[t.kind].trunkH);
    if (trunk.length) {
        const tm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.35, 1, 6), new THREE.MeshStandardMaterial({ color: "#6B4A33", roughness: 1 }), trunk.length);
        trunk.forEach((t, k) => { const h = kinds[t.kind].trunkH * t.s; m4.compose(p3.set(t.x, h / 2, t.z), q4.identity(), s3.set(t.s, h, t.s)); tm.setMatrixAt(k, m4); });
        tm.castShadow = true;
        world.add(tm);
    }
    Object.keys(kinds).forEach((k) => {
        const items = list.filter((t) => t.kind === k);
        if (!items.length) return;
        const K = kinds[k];
        const mesh = new THREE.InstancedMesh(K.crown(), new THREE.MeshStandardMaterial({ color: K.color, roughness: 1, flatShading: true }), items.length);
        items.forEach((t, n) => { m4.compose(p3.set(t.x, K.y * t.s, t.z), q4.identity(), s3.set(t.s, t.s, t.s)); mesh.setMatrixAt(n, m4); addCollider({ type: "circle", x: t.x, z: t.z, r: k === "cactus" ? 0.7 : 0.6 * t.s }); });
        mesh.castShadow = true;
        world.add(mesh);
    });
}

function buildLamps(M) {
    if (M.kind !== "city" && M.kind !== "neon") return;
    const spots = [];
    G.edges.forEach((e) => {
        const A = G.nodes[e.a], B = G.nodes[e.b];
        for (let s = trimOf(A) + 8, k = 0; s < e.path.len - trimOf(B) - 4; s += 34, k++) {
            const o = pathAt(e.path, s, {}), sd = k % 2 ? 1 : -1, off = sd * (e.half + (e.kind === "highway" ? 1.6 : 1.6));
            spots.push([o.x - o.tz * off, o.z + o.tx * off, Math.atan2(o.tz * sd, -o.tx * sd)]);
        }
    });
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.15, 6.5, 6), new THREE.MeshStandardMaterial({ color: "#3A3D45" }), spots.length);
    const lamp = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.18, 1.4), new THREE.MeshBasicMaterial({ color: M.night ? "#FFE6A8" : "#F5F5F5" }), spots.length);
    spots.forEach(([x, z, a], k) => {
        m4.compose(p3.set(x, 3.25, z), q4.identity(), s3.set(1, 1, 1)); pole.setMatrixAt(k, m4);
        m4.compose(p3.set(x, 6.5, z), q4.setFromAxisAngle(UP, a + Math.PI / 2), s3.set(1, 1, 1)); lamp.setMatrixAt(k, m4);
        addCollider({ type: "circle", x, z, r: 0.25, low: true });
    });
    world.add(pole, lamp);
}

function mat(c, e, ei) { return new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, emissive: e || 0x000000, emissiveIntensity: e ? (ei || 1) : 0 }); }
function signMesh(tex, w, h) { return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })); }

// stacja: działka 30×26, front (lokalne +z) przy drodze
function buildStation(f, M) {
    const g = new THREE.Group(), n = !!M.night;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(30, 0.06, 26), mat("#6E737C")); pad.position.y = 0.03; pad.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(18, 0.8, 12), mat("#F4F4F4", n ? "#BFF5CF" : null)); roof.position.set(0, 6, 2); roof.castShadow = true;
    const band = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.5, 12.2), mat("#1F9D55", n ? "#1F9D55" : null)); band.position.set(0, 5.5, 2);
    g.add(pad, roof, band);
    [[-7, -2.5], [7, -2.5], [-7, 6.5], [7, 6.5]].forEach(([px, pz]) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 6, 8), mat("#D9DDE3")); c.position.set(px, 3, pz); g.add(c); });
    [-3, 3].forEach((px) => { const pump = new THREE.Mesh(new THREE.BoxGeometry(1, 1.8, 0.8), mat("#1F9D55")); pump.position.set(px, 0.9, 2); pump.castShadow = true; g.add(pump); });
    const shop = new THREE.Mesh(new THREE.BoxGeometry(14, 4.5, 6), mat("#E8E2D6", n ? "#3A3420" : null)); shop.position.set(0, 2.25, -9.5); shop.castShadow = true;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 0.4), mat("#1F9D55", "#1F9D55")); sign.position.set(-13, 7, 11);
    const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 6, 6), mat("#9AA0A8")); signPole.position.set(-13, 3, 11);
    const ring = new THREE.Mesh(new THREE.RingGeometry(10.5, 11.2, 48), new THREE.MeshBasicMaterial({ color: "#34C759", transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.08, 2);
    g.add(shop, sign, signPole, ring);
    placeGroup(g, f);
    const c = lotPoint(f, 0, 2);
    stations.push({ x: c.x, z: c.z, r: 12, f, rot: f.rot });
    lotCollider(f, 0, -9.5, 7, 3);
    [[-7, -2.5], [7, -2.5], [-7, 6.5], [7, 6.5]].forEach(([px, pz]) => { const p = lotPoint(f, px, pz); addCollider({ type: "circle", x: p.x, z: p.z, r: 0.35 }); });
    const sp = lotPoint(f, -13, 11); addCollider({ type: "circle", x: sp.x, z: sp.z, r: 0.3 });
}
function inStation(x, z) { return stations.find((s) => Math.hypot(s.x - x, s.z - z) < s.r) || null; }

// warsztat: hala z otwartą bramą, plac przed nią
function buildWorkshop(f, M, k) {
    const g = new THREE.Group(), n = !!M.night;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(30, 0.06, 30), mat("#5D626B")); pad.position.y = 0.03; pad.receiveShadow = true; g.add(pad);
    const hall = new THREE.Group();
    const wallM = mat(n ? "#2B2F3D" : "#D6D9DE");
    hall.add(boxAt(22, 7, 0.4, 0, 3.5, -14.8, wallM), boxAt(0.4, 7, 12, -10.8, 3.5, -9, wallM), boxAt(0.4, 7, 12, 10.8, 3.5, -9, wallM), boxAt(22.4, 0.5, 12.4, 0, 7.2, -9, mat("#3A3F4A")));
    hall.add(boxAt(6.6, 1.2, 0.4, -7.6, 6.4, -3.1, wallM), boxAt(6.6, 1.2, 0.4, 7.6, 6.4, -3.1, wallM), boxAt(8.4, 1.2, 0.4, 0, 6.4, -3.1, wallM));
    hall.add(boxAt(0.4, 7, 0.4, -3.5, 3.5, -3.1, wallM), boxAt(0.4, 7, 0.4, 3.5, 3.5, -3.1, wallM));
    const stripe = mat("#F5A524", n ? "#F5A524" : null, 0.8);
    hall.add(boxAt(22.2, 0.35, 0.1, 0, 5.6, -2.85, stripe));
    hall.add(boxAt(3, 0.08, 6, -7, 0.06, -8, mat("#F5A524")), boxAt(3, 0.08, 6, 7, 0.06, -8, mat("#F5A524")));
    g.add(hall);
    const sign = signMesh(textTexture(["WARSZTAT", "tuning · lakier"], n ? "#1F2937" : "#F5A524", n ? "#F5A524" : "#111111"), 7, 3.5); sign.position.set(0, 8.9, -3); g.add(sign);
    const ring = new THREE.Mesh(new THREE.RingGeometry(8.4, 9.1, 48), new THREE.MeshBasicMaterial({ color: "#F5A524", transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.08, 5); g.add(ring);
    hall.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    placeGroup(g, f);
    lotCollider(f, 0, -14.8, 11, 0.3); lotCollider(f, -10.8, -9, 0.3, 6); lotCollider(f, 10.8, -9, 0.3, 6);
    lotCollider(f, -7.2, -3.1, 3.7, 0.3); lotCollider(f, 7.2, -3.1, 3.7, 0.3);
    const c = lotPoint(f, 0, 5);
    workshops.push({ id: mapSpec().id + "-w" + k, x: c.x, z: c.z, r: 9, f, rot: f.rot });
}
function inWorkshop(x, z) { return workshops.find((w) => Math.hypot(w.x - x, w.z - z) < w.r) || null; }

// garaż: budynek z bramą zwijaną, tabliczka „na sprzedaż” / „twój”
const GARAGE_PRICE = { centrum: 900, przedmiescia: 500, przemysl: 380, park: 600, otwarte: 320, wies: 360 };
function buildGarage(f, M, k) {
    const id = M.id + "-g" + k, dist = districtAt(f.x, f.z), price = Math.round((GARAGE_PRICE[dist] || 400) * (0.85 + M.price / 2000) / 10) * 10;
    const g = new THREE.Group(), n = !!M.night;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(16, 0.06, 18), mat("#6A6F78")); pad.position.y = 0.03; pad.receiveShadow = true; g.add(pad);
    const body = boxAt(11, 4.6, 8.5, 0, 2.3, -4.5, mat(n ? "#2E3240" : ["#C9B79C", "#B7C3CF", "#D2C5B8"][k % 3])); body.castShadow = true; body.receiveShadow = true;
    const roof = boxAt(11.6, 0.35, 9.1, 0, 4.75, -4.5, mat("#3F444E"));
    const doorMat = mat("#9BA3AE"), door = boxAt(5.2, 3.4, 0.12, 0, 1.75, -0.2, doorMat);
    g.add(body, roof, door);
    for (let i = 0; i < 6; i++) g.add(boxAt(5.2, 0.04, 0.14, 0, 0.3 + i * 0.55, -0.12, mat("#7D8590")));
    const signMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.4), signMat); sign.position.set(0, 4.0, -0.15); g.add(sign);
    const ring = new THREE.Mesh(new THREE.RingGeometry(5.2, 5.8, 40), new THREE.MeshBasicMaterial({ color: "#3EA6FF", transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.08, 4.2); g.add(ring);
    placeGroup(g, f);
    lotCollider(f, 0, -4.5, 5.5, 4.25);
    const c = lotPoint(f, 0, 4.2);
    const site = { id, x: c.x, z: c.z, r: 5.5, f, rot: f.rot, price, district: dist, name: DISTRICT_NAMES[dist] || dist, door: doorMat, sign: signMat, ring: ring.material };
    garageSites.push(site);
    paintGarage(site);
}
function paintGarage(site) {
    const own = S.garages.includes(site.id);
    if (site.sign.map) site.sign.map.dispose();
    site.sign.map = textTexture(own ? ["TWÓJ GARAŻ"] : ["NA SPRZEDAŻ", fmt(site.price) + " monet"], own ? "#1F9D55" : "#F4F4F4", own ? "#FFFFFF" : "#111111", 256, 86);
    site.sign.needsUpdate = true;
    site.door.color.set(own ? "#2F8F5B" : "#9BA3AE");
    site.ring.color.set(own ? "#34C759" : "#3EA6FF");
}
function inGarage(x, z) { return garageSites.find((g) => Math.hypot(g.x - x, g.z - z) < g.r) || null; }

// strefy driftu: plac z pachołkami oraz kręty odcinek drogi
function buildDriftPlaza(f, M) {
    const g = new THREE.Group(), w = f.hw * 2, d = f.hd * 2;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), mat(M.night ? "#22242E" : "#53575F")); pad.position.y = 0.035; pad.receiveShadow = true; g.add(pad);
    const purple = new THREE.MeshBasicMaterial({ color: "#B54BFF", transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    [[-w * 0.22, 0], [w * 0.22, 0]].forEach(([cx, cz]) => { const r = new THREE.Mesh(new THREE.RingGeometry(9, 9.5, 48), purple); r.rotation.x = -Math.PI / 2; r.position.set(cx, 0.07, cz); g.add(r); });
    const border = new THREE.Mesh(new THREE.EdgesGeometry(new THREE.BoxGeometry(w - 1, 0.01, d - 1)), new THREE.LineBasicMaterial({ color: "#B54BFF" })); border.position.y = 0.08; g.add(border);
    const cones = [];
    [[-w * 0.22, 0], [w * 0.22, 0]].forEach(([cx, cz]) => cones.push([cx, cz]));
    for (let k = -2; k <= 2; k++) cones.push([k * w * 0.09, d * 0.3], [k * w * 0.09, -d * 0.3]);
    const cm = new THREE.InstancedMesh(new THREE.ConeGeometry(0.35, 0.9, 10), new THREE.MeshStandardMaterial({ color: "#FF6A1A", emissive: M.night ? "#FF6A1A" : "#000000", emissiveIntensity: 0.4 }), cones.length);
    const coneCols = [];
    cones.forEach(([x, z], k) => { m4.compose(p3.set(x, 0.45, z), q4.identity(), s3.set(1, 1, 1)); cm.setMatrixAt(k, m4); const p = lotPoint(f, x, z); coneCols.push(addCollider({ type: "circle", x: p.x, z: p.z, r: 0.35, low: true, cone: true, mesh: cm, idx: k, lx: x, lz: z })); });
    g.add(cm);
    const sign = signMesh(textTexture(["STREFA DRIFTU"], "#2A1240", "#E9B8FF", 256, 64), 8, 2); sign.position.set(0, 3.2, d / 2 - 0.5);
    const poles = [-3.8, 3.8].map((x) => boxAt(0.15, 3, 0.15, x, 1.5, d / 2 - 0.5, mat("#3A3D45")));
    g.add(sign, ...poles);
    placeGroup(g, f);
    zones.push({ id: mapSpec().id + "-plac", kind: "plac", name: "Plac do driftu", f, x: f.x, z: f.z, thresholds: [3500, 8000, 14000], time: 60, cones: coneCols,
        inside: (x, z) => { const dx = x - f.x, dz = z - f.z, c = Math.cos(f.rot), s = Math.sin(f.rot); return Math.abs(dx * c - dz * s) < f.hw && Math.abs(dx * s + dz * c) < f.hd + 6; } });
}
function buildDriftSection(M) {
    // najbardziej kręta krawędź mapy (serpentyna na mapie zimowej)
    let best = null, bestK = 0;
    G.edges.forEach((e) => {
        if (e.kind === "highway" || e.path.len < 160) return;
        let turn = 0; const p = e.path;
        for (let i = 1; i < p.n - 1; i++) turn += Math.abs(wrapAngle(Math.atan2(p.z[i + 1] - p.z[i], p.x[i + 1] - p.x[i]) - Math.atan2(p.z[i] - p.z[i - 1], p.x[i] - p.x[i - 1])));
        const k = turn / p.len * Math.min(1, p.len / 250);
        if (k > bestK) { bestK = k; best = e; }
    });
    if (!best) return;
    const e = best, A = G.nodes[e.a], B = G.nodes[e.b], s0 = trimOf(A) + 10, s1 = e.path.len - trimOf(B) - 10;
    const red = new GeoBuilder(), white = new GeoBuilder();
    [-1, 1].forEach((sd) => { for (let s = s0, k = 0; s < s1 - 3; s += 3, k++) ribbon(k % 2 ? red : white, e.path, s, s + 3, sd * (e.half - 0.1) - 0.7, sd * (e.half - 0.1) + 0.0, 0.05, 3); });
    const rm = red.mesh(new THREE.MeshBasicMaterial({ color: "#D7263D" })), wm = white.mesh(new THREE.MeshBasicMaterial({ color: "#F4F4F4" }));
    if (rm) world.add(rm); if (wm) world.add(wm);
    const mid = pathAt(e.path, (s0 + s1) / 2, {});
    zones.push({ id: M.id + "-odcinek", kind: "odcinek", name: M.kind === "winter" ? "Serpentyna" : "Kręty odcinek", e, s0, s1, x: mid.x, z: mid.z,
        thresholds: [3000, 7000, 12000], time: 75,
        inside: (x, z) => { const q = roadQuery(x, z); return q.e === e && q.s > s0 && q.s < s1 && q.d < e.half + 3; } });
}
function zoneAt(x, z) { return zones.find((zn) => Math.hypot(zn.x - x, zn.z - z) < 400 && zn.inside(x, z)) || null; }
