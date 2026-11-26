// Autostrada — modele aut z profilu bocznego (ExtrudeGeometry), felgi z LatheGeometry, lakier i części wizualne.
// Układ lokalny auta: +z przód, +x prawa strona... (lustrzanie: x>0 to lewa strona kierowcy przy widoku z tyłu — bez znaczenia dla brył).

const MAT = { // wspólne, niezmienne materiały
    glass: null, trim: null, chrome: null, tyre: null, steel: null, head: null, tail: null, dark: null, rubber: null
};
function initCarMaterials() {
    MAT.glass = new THREE.MeshPhysicalMaterial({ color: "#141A24", metalness: 0.3, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 });
    MAT.trim = new THREE.MeshStandardMaterial({ color: "#16181D", roughness: 0.75 });
    MAT.chrome = new THREE.MeshStandardMaterial({ color: "#D8DCE2", metalness: 1, roughness: 0.18 });
    MAT.tyre = new THREE.MeshStandardMaterial({ color: "#141518", roughness: 0.92 });
    MAT.steel = new THREE.MeshStandardMaterial({ color: "#9097A0", metalness: 0.7, roughness: 0.4 });
    MAT.gold = new THREE.MeshStandardMaterial({ color: "#C9A24A", metalness: 0.9, roughness: 0.3 });
    MAT.black = new THREE.MeshStandardMaterial({ color: "#2A2D33", metalness: 0.6, roughness: 0.35 });
    MAT.head = new THREE.MeshStandardMaterial({ color: "#FFF6D5", emissive: "#FFF1C1", emissiveIntensity: 1.2 });
    MAT.drl = new THREE.MeshStandardMaterial({ color: "#E8F6FF", emissive: "#CFEFFF", emissiveIntensity: 1.6 });
    MAT.disc = new THREE.MeshStandardMaterial({ color: "#5A5F66", metalness: 0.8, roughness: 0.5 });
}
initCarMaterials();
function setEnvOnCarMaterials(env) { [MAT.glass, MAT.chrome, MAT.steel, MAT.gold, MAT.black].forEach((m) => { m.envMap = env; m.needsUpdate = true; }); }

function paintMaterial(color, finish, simple) {
    const f = FINISHES[finish] || FINISHES.gloss;
    if (simple) return new THREE.MeshStandardMaterial({ color, metalness: Math.min(0.5, f.metalness), roughness: Math.max(0.35, f.roughness) });
    return new THREE.MeshPhysicalMaterial({ color, metalness: f.metalness, roughness: f.roughness, clearcoat: f.clearcoat, clearcoatRoughness: 0.08, envMap: envMap, envMapIntensity: 1.1 });
}
function applyFinish(mat, finish) {
    const f = FINISHES[finish] || FINISHES.gloss;
    mat.metalness = f.metalness; mat.roughness = f.roughness;
    if ("clearcoat" in mat) mat.clearcoat = f.clearcoat;
}

// geometria wyciągnięta z kształtu w płaszczyźnie (z, y) na szerokość w, wyśrodkowana na osi x
function extrudeSide(shape, w, bevel, segs) {
    const bt = bevel ? Math.min(bevel, w * 0.2) : 0;
    const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.01, w - bt * 2), bevelEnabled: !!bevel, bevelThickness: bt, bevelSize: bt * 0.8, bevelSegments: bevel ? 3 : 0, curveSegments: segs || 10 });
    g.rotateY(-Math.PI / 2);
    g.translate((w - bt * 2) / 2, 0, 0);
    return g;
}
function boxAt(w, h, d, x, y, z, mat) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; }
function rod(a, b, r, mat) { // walec między dwoma punktami (słupki, wsporniki)
    const d = new THREE.Vector3().subVectors(b, a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), mat);
    m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UP, d.normalize());
    return m;
}

// ---------- karoseria ----------
function bodyShape(s) {
    const L = s.L, yB = s.ride, rA = s.WR + 0.07, zr = -L / 2, zf = L / 2, sh = new THREE.Shape();
    const r = s.box ? 0.04 : s.round || 0.1;
    sh.moveTo(zr + 0.18, yB);
    // tył
    if (s.box) { sh.lineTo(zr, yB + 0.08); sh.lineTo(zr, s.tail); }
    else { sh.lineTo(zr + 0.02, yB + 0.1); sh.quadraticCurveTo(zr - 0.04, (yB + s.tail) / 2, zr + 0.02, s.tail - 0.05); }
    sh.quadraticCurveTo(zr + 0.04, s.deck, zr + 0.25 + r, s.deck);
    // pokrywa bagażnika → podstawa kabiny
    if (s.ducktail) { sh.lineTo(zr + 0.12, s.deck + 0.06); sh.lineTo(zr + 0.4, s.deck); }
    if (s.truck) { sh.lineTo(s.cab[0] - 0.2, s.deck); sh.lineTo(s.cab[0] - 0.2, s.belt); }
    sh.lineTo(s.cab[0], s.belt);
    sh.lineTo(s.cab[3], s.belt);
    // maska i nos
    const hoodEnd = zf - (s.wedge ? 0.12 : 0.3);
    if (s.wedge) sh.quadraticCurveTo(zf - 0.9, s.hood, hoodEnd, s.nose + 0.06);
    else sh.quadraticCurveTo((s.cab[3] + hoodEnd) / 2, s.hood + 0.02, hoodEnd, s.hood - (s.box ? 0 : 0.05));
    if (s.box) { sh.lineTo(zf, s.hood - 0.04); sh.lineTo(zf, yB + 0.1); }
    else { sh.quadraticCurveTo(zf + 0.02, (s.hood + s.nose) / 2 + 0.02, zf, s.nose); sh.quadraticCurveTo(zf + 0.03, yB + 0.12, zf - 0.1, yB + 0.04); }
    sh.lineTo(zf - 0.2, yB);
    // spód z nadkolami
    [s.axF, s.axR].forEach((az) => {
        sh.lineTo(az + rA, yB);
        sh.absarc(az, s.WR, rA, 0, Math.PI, false);
        sh.lineTo(az - rA, yB);
    });
    sh.lineTo(zr + 0.18, yB);
    return sh;
}
function cabinShapes(s) {
    const g = new THREE.Shape(), top = s.roof - 0.07, c = s.cab;
    g.moveTo(c[0], s.belt - 0.02);
    if (s.fastback) g.quadraticCurveTo(c[1] - 0.25, top - 0.02, c[1], top);
    else g.lineTo(c[1], top);
    g.lineTo(c[2], top);
    g.quadraticCurveTo(c[2] + (c[3] - c[2]) * 0.15, top - 0.01, c[3], s.belt - 0.02);
    g.lineTo(c[0], s.belt - 0.02);
    const roof = new THREE.Shape();
    roof.moveTo(c[1] - 0.04, top - 0.01);
    roof.lineTo(c[2] + 0.04, top - 0.01);
    roof.quadraticCurveTo(c[2] + 0.02, s.roof, c[2] - 0.08, s.roof);
    roof.lineTo(c[1] + 0.08, s.roof);
    roof.quadraticCurveTo(c[1] - 0.04, s.roof, c[1] - 0.04, top - 0.01);
    return { glass: g, roof };
}

// ---------- koła ----------
const WHEEL_CACHE = new Map();
function wheelParts(WR, style) {
    const key = WR.toFixed(2) + ":" + style;
    if (WHEEL_CACHE.has(key)) return WHEEL_CACHE.get(key);
    const tw = WR * 0.72, rim = WR * 0.64;
    const tyre = new THREE.LatheGeometry([
        new THREE.Vector2(rim, -tw / 2), new THREE.Vector2(WR - 0.05, -tw / 2), new THREE.Vector2(WR, -tw / 2 + 0.05),
        new THREE.Vector2(WR, tw / 2 - 0.05), new THREE.Vector2(WR - 0.05, tw / 2), new THREE.Vector2(rim, tw / 2)
    ], 20);
    tyre.rotateZ(Math.PI / 2);
    const parts = { tyre, tw, rim, style, items: [] };
    // tarcza felgi (zagłębiona), piasta i ramiona
    const dish = new THREE.CylinderGeometry(rim, rim * (style === 3 ? 0.98 : 0.9), 0.05, 20); dish.rotateZ(Math.PI / 2);
    parts.items.push({ geo: dish, mat: style === 0 ? "steel" : style === 3 ? "gold" : style === 2 ? "black" : "chrome", x: tw / 2 - 0.06 });
    const hub = new THREE.CylinderGeometry(rim * 0.22, rim * 0.22, 0.08, 10); hub.rotateZ(Math.PI / 2);
    parts.items.push({ geo: hub, mat: "chrome", x: tw / 2 - 0.01 });
    const spokes = style === 1 ? 5 : style === 2 ? 10 : style === 3 ? 6 : 0;
    for (let k = 0; k < spokes; k++) {
        const sp = new THREE.BoxGeometry(0.05, rim * 0.82, style === 2 ? 0.025 : 0.06);
        sp.translate(0, rim * 0.48, 0); sp.rotateX(k / spokes * Math.PI * 2);
        parts.items.push({ geo: sp, mat: style === 3 ? "chrome" : style === 2 ? "chrome" : "chrome", x: tw / 2 - 0.02 });
    }
    if (style === 3) { const lip = new THREE.TorusGeometry(rim * 0.98, 0.025, 6, 24); lip.rotateY(Math.PI / 2); parts.items.push({ geo: lip, mat: "chrome", x: tw / 2 - 0.01 }); }
    const disc = new THREE.CylinderGeometry(rim * 0.7, rim * 0.7, 0.03, 14); disc.rotateZ(Math.PI / 2);
    parts.items.push({ geo: disc, mat: "disc", x: 0 });
    WHEEL_CACHE.set(key, parts);
    return parts;
}
function wheelMesh(WR, style, side, simple) {
    const p = wheelParts(WR, simple ? 0 : style), g = new THREE.Group();
    const t = new THREE.Mesh(p.tyre, MAT.tyre); t.castShadow = !simple; g.add(t);
    p.items.forEach((it) => { if (simple && it.mat === "disc") return; const m = new THREE.Mesh(it.geo, MAT[it.mat]); m.position.x = it.x * side; if (side < 0) m.rotation.y = Math.PI; g.add(m); });
    return g;
}

// ---------- części wizualne ----------
function spoilerMesh(s, lvl, paint) {
    const g = new THREE.Group(), W = s.W, z = -s.L / 2 + 0.28, y = s.deck;
    if (lvl === 1) { // lotka na klapie
        const sh = new THREE.Shape(); sh.moveTo(-0.22, 0); sh.lineTo(0.12, 0); sh.lineTo(-0.2, 0.09); sh.lineTo(-0.24, 0.07); sh.lineTo(-0.22, 0);
        const m = new THREE.Mesh(extrudeSide(sh, W * 0.88, 0.02), paint); m.position.set(0, y, z); g.add(m);
    } else {
        const h = lvl === 2 ? 0.24 : 0.42, span = W * (lvl === 2 ? 0.9 : 1.0), chord = lvl === 2 ? 0.28 : 0.36;
        const sh = new THREE.Shape(); sh.moveTo(-chord / 2, 0); sh.quadraticCurveTo(0, 0.07, chord / 2, 0.02); sh.lineTo(chord / 2, 0.035); sh.quadraticCurveTo(0, 0.1, -chord / 2, 0.03); sh.lineTo(-chord / 2, 0);
        const wing = new THREE.Mesh(extrudeSide(sh, span, 0.01), lvl === 3 ? MAT.black : paint); wing.position.set(0, y + h, z - 0.05); wing.rotation.x = -0.12; g.add(wing);
        [-1, 1].forEach((sd) => {
            g.add(rod(new THREE.Vector3(sd * W * 0.3, y, z), new THREE.Vector3(sd * W * 0.3, y + h + 0.02, z - 0.06), 0.025, MAT.black));
            if (lvl === 3) g.add(boxAt(0.02, 0.18, chord + 0.06, sd * span / 2, y + h + 0.03, z - 0.05, MAT.black));
        });
    }
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
}
function neonMesh(s, color) {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 4, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(s.W * 2.2, s.L * 1.5), new THREE.MeshBasicMaterial({ color, map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.06;
    const g = new THREE.Group(); g.add(glow);
    const strip = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2 });
    [-1, 1].forEach((sd) => g.add(boxAt(0.04, 0.03, s.L * 0.6, sd * (s.W / 2 - 0.15), s.ride + 0.02, 0, strip)));
    g.userData.glow = glow;
    return g;
}

// ---------- pełny model ----------
// look: { color, finish, accent, spoiler, rims, low, neon } · opts: { simple, police, civil }
function buildCar(spec, look, opts) {
    opts = opts || {}; look = look || {};
    const s = spec.shape, simple = !!opts.simple, g = new THREE.Group(), body = new THREE.Group();
    const paint = paintMaterial(look.color || spec.color || "#888", look.finish || "gloss", simple);
    const accent = look.accent ? paintMaterial(look.accent, look.finish || "gloss", simple) : paint;
    g.add(body);
    const bev = simple ? 0 : 0.09;
    const lower = new THREE.Mesh(extrudeSide(bodyShape(s), s.W, bev, simple ? 4 : 10), paint);
    const cab = cabinShapes(s), cw = s.W * (s.box ? 0.92 : 0.84);
    const glass = new THREE.Mesh(extrudeSide(cab.glass, cw, simple ? 0 : 0.04, simple ? 3 : 8), simple ? MAT.trim : MAT.glass);
    const roof = new THREE.Mesh(extrudeSide(cab.roof, cw + 0.03, simple ? 0 : 0.03, simple ? 3 : 8), accent);
    [lower, glass, roof].forEach((m) => { m.castShadow = true; m.receiveShadow = !simple; body.add(m); });
    const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
    if (!simple) { // słupki A i C w kolorze dachu
        [-1, 1].forEach((sd) => {
            const x = sd * cw / 2;
            body.add(rod(v3(x, s.belt, s.cab[3]), v3(x, s.roof - 0.05, s.cab[2]), 0.035, accent));
            body.add(rod(v3(x, s.belt, s.cab[0]), v3(x, s.roof - 0.05, s.cab[1]), 0.04, accent));
            if (s.cab[2] - s.cab[1] > 1.1) body.add(rod(v3(x, s.belt, (s.cab[1] + s.cab[2]) / 2 - 0.1), v3(x, s.roof - 0.05, (s.cab[1] + s.cab[2]) / 2 - 0.1), 0.03, MAT.trim));
            body.add(boxAt(0.08, 0.06, 0.14, sd * (s.W / 2 + 0.05), s.belt + 0.1, s.cab[3] - 0.12, accent)); // lusterko
            body.add(boxAt(0.04, 0.12, s.L * 0.42, sd * (s.W / 2 + 0.005), s.ride + 0.08, (s.axF + s.axR) / 2, MAT.trim)); // próg
        });
    }
    // zderzaki, grill, światła
    const yB = s.ride, zf = s.L / 2, zr = -s.L / 2;
    body.add(boxAt(s.W * 0.96, 0.16, 0.14, 0, yB + 0.1, zf - 0.04, MAT.trim));
    body.add(boxAt(s.W * 0.96, 0.16, 0.14, 0, yB + 0.1, zr + 0.04, MAT.trim));
    body.add(boxAt(s.W * 0.42, Math.max(0.08, (s.nose - yB) * 0.35), 0.05, 0, yB + 0.24 + (s.nose - yB) * 0.15, zf + (s.box ? 0.0 : -0.03), MAT.trim));
    const head = MAT.head, tail = new THREE.MeshStandardMaterial({ color: "#7A1016", emissive: "#FF2A2A", emissiveIntensity: 0.6 });
    const hy = s.box ? s.hood - 0.16 : (s.nose + s.hood) / 2 - 0.02;
    if (s.lights === "round") [-1, 1].forEach((sd) => { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 14), head); l.rotation.x = Math.PI / 2; l.position.set(sd * s.W * 0.33, hy, zf + 0.0); body.add(l); });
    else if (s.lights === "strip") { body.add(boxAt(s.W * 0.86, 0.05, 0.04, 0, hy + 0.02, zf - 0.02, MAT.drl)); [-1, 1].forEach((sd) => body.add(boxAt(0.3, 0.07, 0.04, sd * s.W * 0.33, hy - 0.06, zf - 0.03, head))); }
    else if (s.lights === "popup") { [-1, 1].forEach((sd) => { body.add(boxAt(0.42, 0.03, 0.32, sd * s.W * 0.3, s.hood - 0.03, zf - 0.38, MAT.trim)); body.add(boxAt(0.3, 0.06, 0.04, sd * s.W * 0.33, yB + 0.28, zf - 0.02, head)); }); }
    else [-1, 1].forEach((sd) => body.add(boxAt(0.36, 0.14, 0.05, sd * s.W * 0.32, hy, zf - (s.box ? 0 : 0.03), head)));
    const ty = s.box ? s.tail - 0.25 : (s.tail + s.deck) / 2 - 0.08;
    if (s.lights === "strip" || s.fastback) body.add(boxAt(s.W * 0.9, 0.07, 0.04, 0, ty, zr + (s.box ? -0.01 : 0.04), tail));
    else if (s.lights === "round") [-1, 1].forEach((sd) => { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 12), tail); l.rotation.x = Math.PI / 2; l.position.set(sd * s.W * 0.34, ty, zr); body.add(l); });
    else [-1, 1].forEach((sd) => body.add(boxAt(0.34, 0.14, 0.05, sd * s.W * 0.33, ty, zr - (s.box ? 0.01 : -0.03), tail)));
    if (!simple) [-1, 1].forEach((sd) => { if (spec.drive === "fwd" && sd > 0) return; const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.16, 10), MAT.chrome); ex.rotation.x = Math.PI / 2; ex.position.set(sd * s.W * 0.28, yB + 0.06, zr - 0.04); body.add(ex); });
    // dodatki z charakterem
    if (s.spare) { const w = wheelMesh(s.WR, 0, 1, simple); w.rotation.y = Math.PI / 2; w.position.set(0, s.tail * 0.62, zr - 0.2); body.add(w); }
    if (s.rack) { [-0.3, 0, 0.3].forEach((f) => body.add(boxAt(cw * 0.9, 0.03, 0.04, 0, s.roof + 0.14, (s.cab[1] + s.cab[2]) / 2 + f * (s.cab[2] - s.cab[1]), MAT.trim))); [-1, 1].forEach((sd) => body.add(boxAt(0.04, 0.04, (s.cab[2] - s.cab[1]) * 0.8, sd * cw * 0.45, s.roof + 0.14, (s.cab[1] + s.cab[2]) / 2, MAT.trim))); [-1, 1].forEach((sd) => body.add(boxAt(0.05, 0.12, 0.05, sd * cw * 0.45, s.roof + 0.05, (s.cab[1] + s.cab[2]) / 2, MAT.trim))); }
    if (s.rails) [-1, 1].forEach((sd) => body.add(boxAt(0.05, 0.05, (s.cab[2] - s.cab[1]) * 0.9, sd * cw * 0.44, s.roof + 0.04, (s.cab[1] + s.cab[2]) / 2, MAT.chrome)));
    if (s.lightbar) body.add(boxAt(s.W * 0.9, 0.04, 0.04, 0, s.belt + 0.02, zf - 0.25, new THREE.MeshStandardMaterial({ color: "#7AE7FF", emissive: "#7AE7FF", emissiveIntensity: 1.5 })));
    if (s.flares) [s.axF, s.axR].forEach((az) => [-1, 1].forEach((sd) => { const f = boxAt(0.12, 0.2, s.WR * 2.5, sd * (s.W / 2 + 0.02), s.WR + 0.18, az, paint); f.castShadow = true; body.add(f); }));
    if (s.wing && !look.spoiler) body.add(spoilerMesh(s, 3, paint));
    if (!simple && !s.box && !s.wing && s.ducktail && !look.spoiler) body.add(spoilerMesh(s, 1, paint));
    if (look.spoiler) { const sp = spoilerMesh(s, look.spoiler, paint); sp.name = "spoiler"; body.add(sp); }
    // policja: oklejenie i belka świateł
    let siren = null;
    if (opts.police) {
        [-1, 1].forEach((sd) => body.add(boxAt(0.02, 0.16, s.L * 0.7, sd * (s.W / 2 + 0.06), s.belt - 0.2, 0, new THREE.MeshStandardMaterial({ color: "#1E4FD8", roughness: 0.5 }))));
        const red = new THREE.MeshStandardMaterial({ color: "#661010", emissive: "#FF2030", emissiveIntensity: 0.2 }), blue = new THREE.MeshStandardMaterial({ color: "#101866", emissive: "#2060FF", emissiveIntensity: 0.2 });
        body.add(boxAt(cw * 0.42, 0.1, 0.22, -cw * 0.22, s.roof + 0.06, (s.cab[1] + s.cab[2]) / 2, red));
        body.add(boxAt(cw * 0.42, 0.1, 0.22, cw * 0.22, s.roof + 0.06, (s.cab[1] + s.cab[2]) / 2, blue));
        siren = { red, blue };
    }
    if (s.truck) body.add(boxAt(s.W * 0.98, 0.04, s.L * 0.62, 0, s.deck + 0.02, -s.L * 0.15, MAT.steel));
    body.traverse((o) => { if (o.isMesh && !simple) o.castShadow = true; });
    // koła
    const wheels = [], track = s.W / 2 - wheelParts(s.WR, 0).tw / 2 + (s.flares ? 0.06 : 0.02);
    const rimStyle = look.rims || s.rim || 0;
    [[1, s.axF], [-1, s.axF], [1, s.axR], [-1, s.axR]].forEach(([sd, az]) => {
        const holder = new THREE.Group(); holder.position.set(sd * track, s.WR, az);
        const spinner = new THREE.Group(); spinner.add(wheelMesh(s.WR, rimStyle, sd, simple)); holder.add(spinner); g.add(holder);
        wheels.push({ holder, spinner, front: az > 0, side: sd });
    });
    let neon = null;
    if (look.neon) { neon = neonMesh(s, NEON_COLORS[look.neon - 1]); g.add(neon); }
    body.position.y = -(look.low || 0) * 0.02;
    g.userData = { wheels, tail, WR: s.WR, paint, accent, body, siren, neon, shape: s };
    return g;
}
function disposeCar(g) {
    if (!g) return;
    g.traverse((o) => {
        if (!o.isMesh) return;
        if (o.geometry && !isCachedWheelGeo(o.geometry)) o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => { if (!Object.values(MAT).includes(m)) { if (m.map) m.map.dispose(); m.dispose(); } });
    });
}
function isCachedWheelGeo(geo) { for (const p of WHEEL_CACHE.values()) { if (p.tyre === geo || p.items.some((i) => i.geo === geo)) return true; } return false; }

// mapa otoczenia z gradientu nieba — odbicia na lakierze i szybach
function buildEnvMap(M) {
    const envScene = new THREE.Scene();
    const geo = new THREE.SphereGeometry(50, 32, 16), col = [], top = new THREE.Color(M.sky), mid = new THREE.Color(M.fog), bot = new THREE.Color(M.ground);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 50, c = y > 0 ? mid.clone().lerp(top, Math.pow(y, 0.6)) : mid.clone().lerp(bot, Math.min(1, -y * 3)); col.push(c.r, c.g, c.b); }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    envScene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    // jasne panele jak w studiu — refleksy na lakierze
    const panel = new THREE.MeshBasicMaterial({ color: M.night ? "#8899FF" : "#FFFFFF" });
    [[0, 40, 0, 30, 8], [30, 20, -20, 6, 30], [-30, 15, 25, 6, 24]].forEach(([x, y, z, w, d]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1, d), panel); m.position.set(x, y, z); m.lookAt(0, 0, 0); envScene.add(m); });
    const pm = new THREE.PMREMGenerator(renderer);
    const rt = pm.fromScene(envScene, 0.02);
    pm.dispose();
    envScene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    return rt.texture;
}
