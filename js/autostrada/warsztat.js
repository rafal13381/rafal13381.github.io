// Autostrada — warsztat: osobna scena z podnośnikiem, tuning z poziomami, podgląd parametrów, animacje montażu,
// lakiernia z falą koloru. Przy prefers-reduced-motion zmiany są natychmiastowe (Anim).

const WS = { scene: null, cam: null, car: null, lift: null, flash: null, sparks: [], angle: 0.7, pitch: 0.32, dist: 7.6, drag: null, tab: "perf",
    site: null, unseen: false, painted: false, preview: null, hover: null, busy: false, mist: [] };

function workshopPrompt(slow) {
    const w = inWorkshop(P.x, P.z);
    if (!w || !slow || raceActive()) return false;
    return setPrompt("ws" + w.id, ["Warsztat", "Tuning, felgi, neony i lakier."], [{ label: "Wjedź do warsztatu", run: () => openWorkshop(w) }]);
}

// ---------- scena wnętrza ----------
function buildWorkshopScene() {
    const sc = new THREE.Scene();
    sc.background = new THREE.Color("#15171C");
    sc.fog = new THREE.Fog("#15171C", 18, 40);
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d"); g.fillStyle = "#2B2E35"; g.fillRect(0, 0, 256, 256); g.strokeStyle = "#3A3E47"; g.lineWidth = 2;
    for (let i = 0; i <= 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
    const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(8, 8); tex.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.1 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
    const wallM = new THREE.MeshStandardMaterial({ color: "#23262D", roughness: 0.9 });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(40, 12), wallM); back.position.set(0, 6, -9); sc.add(back);
    const left = new THREE.Mesh(new THREE.PlaneGeometry(40, 12), wallM); left.position.set(-11, 6, 0); left.rotation.y = Math.PI / 2; sc.add(left);
    const right = left.clone(); right.position.x = 11; right.rotation.y = -Math.PI / 2; sc.add(right);
    const stripe = new THREE.MeshStandardMaterial({ color: "#F5A524", emissive: "#F5A524", emissiveIntensity: 0.35 });
    sc.add(boxAt(22, 0.18, 0.05, 0, 2.6, -8.95, stripe));
    // lampy sufitowe (świecące pasy)
    const lamp = new THREE.MeshBasicMaterial({ color: "#FFFFFF" });
    [-2.5, 2.5].forEach((x) => sc.add(boxAt(0.3, 0.06, 8, x, 7.5, 0, lamp)));
    // szafka, opony, podnośnik
    sc.add(boxAt(3, 1.8, 0.8, -7.5, 0.9, -8.4, new THREE.MeshStandardMaterial({ color: "#B42318", metalness: 0.4, roughness: 0.5 })));
    for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.18, 8, 18), MAT.tyre); t.rotation.x = Math.PI / 2; t.position.set(7.6, 0.18 + i * 0.36, -7.6); sc.add(t); }
    const lift = new THREE.Group(), liftM = new THREE.MeshStandardMaterial({ color: "#3E63DD", metalness: 0.5, roughness: 0.4 });
    [-1, 1].forEach((sd) => { lift.add(boxAt(0.35, 0.12, 4.8, sd * 0.9, 0.06, 0, liftM)); });
    sc.add(lift);
    [-1, 1].forEach((sd) => sc.add(boxAt(0.4, 3.6, 0.4, sd * 2.4, 1.8, 0, liftM)));
    // światło
    sc.add(new THREE.HemisphereLight(0xffffff, 0x202020, 0.9));
    const key = new THREE.SpotLight(0xffffff, 380, 30, 0.6, 0.5, 1.6); key.position.set(4, 8, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); sc.add(key, key.target);
    const rim = new THREE.SpotLight(0x9fc4ff, 200, 30, 0.7, 0.6, 1.6); rim.position.set(-6, 6, -5); sc.add(rim, rim.target);
    const flash = new THREE.PointLight(0xFFD27A, 0, 12); flash.position.set(0, 1.2, 0); sc.add(flash);
    // iskry i mgiełka lakieru
    const dot = document.createElement("canvas"); dot.width = dot.height = 32;
    const dg = dot.getContext("2d"), gr = dg.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); dg.fillStyle = gr; dg.fillRect(0, 0, 32, 32);
    const dtex = new THREE.CanvasTexture(dot);
    for (let i = 0; i < 40; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dtex, color: "#FFC46B", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.visible = false; s.scale.setScalar(0.12); sc.add(s); WS.sparks.push({ s, life: 0, vx: 0, vy: 0, vz: 0 }); }
    for (let i = 0; i < 24; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dtex, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; sc.add(s); WS.mist.push({ s, life: 0 }); }
    WS.scene = sc; WS.lift = lift; WS.flash = flash;
    WS.cam = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
}
function wsBuildCar(lookOverride, tuneOverride) {
    if (WS.car) { WS.scene.remove(WS.car); disposeCar(WS.car); }
    const look = Object.assign({}, lookOf(S.car), visualTune(S.car), lookOverride || {}, tuneOverride ? { spoiler: tuneOverride.spoiler || 0, rims: tuneOverride.rims || 0, low: tuneOverride.low || 0, neon: tuneOverride.neon || 0 } : {});
    WS.car = buildCar(carSpec(), look);
    WS.car.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    WS.car.position.y = WS.lift.position.y;
    WS.scene.add(WS.car);
}
function openWorkshop(w) {
    if (!WS.scene) buildWorkshopScene();
    WS.site = w; WS.painted = false; WS.preview = null; WS.hover = null; WS.tab = "perf";
    WS.unseen = stars() > 0 && !policeSeesPlayer();
    WS.lift.position.y = 0;
    wsBuildCar();
    state = "workshop";
    Object.keys(keys).forEach((k) => { keys[k] = false; });
    P.vx = P.vz = P.w = 0;
    wrap.classList.add("is-workshop");
    $("ws").hidden = false;
    renderWorkshop(); renderShop();
    resize();
}
function closeWorkshop() {
    if (WS.busy) Anim.finishAll();
    $("ws").hidden = true;
    wrap.classList.remove("is-workshop");
    if (WS.painted && WS.unseen && stars() > 0) policeReduce(2, "Nowy lakier — policja szuka innego auta");
    placePlayerMesh(); save(); renderShop();
    state = "pause"; start();
}

// ---------- panel ----------
const STATS = [
    ["vmax", "Prędkość maks.", 260, (c) => c.vmax, (v) => Math.round(v) + " km/h"],
    ["accel", "Przyspieszenie", 17, (c) => c.accel, (v) => v.toFixed(1).replace(".", ",")],
    ["handling", "Prowadzenie", 1.6, (c) => c.steer * Math.sqrt(c.handling) / 0.6, (v) => v.toFixed(2).replace(".", ",")],
    ["gripF", "Przyczepność przód", 1.8, (c) => c.gripF, (v) => v.toFixed(2).replace(".", ",")],
    ["gripR", "Przyczepność tył", 1.8, (c) => c.gripR, (v) => v.toFixed(2).replace(".", ",")],
    ["brake", "Hamowanie", 32, (c) => c.brake, (v) => v.toFixed(1).replace(".", ",")],
    ["dur", "Wytrzymałość", 3.2, (c) => c.dur, (v) => "×" + v.toFixed(2).replace(".", ",")]
];
function renderStats(previewTune) {
    const box = $("wsStats"); box.textContent = "";
    const now = effSpec(S.car), next = previewTune ? effSpec(S.car, previewTune) : null;
    STATS.forEach(([id, label, max, get, show]) => {
        const a = get(now), b = next ? get(next) : a;
        const row = document.createElement("div"); row.className = "ws-stat";
        const head = document.createElement("div"); head.className = "ws-stat-head";
        head.append(Object.assign(document.createElement("span"), { textContent: label }), Object.assign(document.createElement("b"), { textContent: show(b) + (Math.abs(b - a) > 1e-6 ? (b > a ? " ▲" : " ▼") : "") }));
        const track = document.createElement("div"); track.className = "ws-track";
        const base = Object.assign(document.createElement("i"), { className: "ws-base" }); base.style.width = clamp(Math.min(a, b) / max * 100, 0, 100) + "%";
        track.append(base);
        if (Math.abs(b - a) > 1e-6) { const d = Object.assign(document.createElement("i"), { className: "ws-delta " + (b > a ? "is-up" : "is-down") }); d.style.left = clamp(Math.min(a, b) / max * 100, 0, 100) + "%"; d.style.width = clamp(Math.abs(b - a) / max * 100, 0, 100) + "%"; track.append(d); }
        row.append(head, track); box.append(row);
    });
}
function renderWorkshop() {
    const car = carSpec();
    setText("wsCoins", fmt(S.coins));
    $("wsCar").textContent = car.name;
    document.querySelectorAll("#ws [data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === WS.tab)));
    const box = $("wsList"); box.textContent = "";
    if (WS.tab === "paint") renderPaint(box);
    else PARTS.filter((p) => p.kind === (WS.tab === "perf" ? "perf" : "look")).forEach((p) => {
        const cur = tuneOf(car.id)[p.id] || 0, row = document.createElement("div"); row.className = "ws-part";
        const name = document.createElement("div"); name.className = "ws-part-name";
        name.append(Object.assign(document.createElement("b"), { textContent: p.name }), Object.assign(document.createElement("span"), { textContent: cur ? p.levels[cur - 1] : "seryjne" }));
        const lv = document.createElement("div"); lv.className = "ws-levels";
        [1, 2, 3].forEach((l) => {
            const price = partPrice(car, p, l), owned = l <= cur && !(p.kind === "look" && l < cur);
            const b = Object.assign(document.createElement("button"), { type: "button", className: "ws-lvl" + (l === cur ? " is-on" : owned ? " is-owned" : "") });
            b.append(Object.assign(document.createElement("span"), { textContent: p.kind === "look" ? p.levels[l - 1] : "Poz. " + l }), Object.assign(document.createElement("small"), { textContent: l === cur ? "zamontowane" : p.kind === "perf" && l < cur ? "w zestawie" : fmt(price) + " monet" + (S.coins < price ? " · brakuje " + fmt(price - S.coins) : "") }));
            b.disabled = WS.busy || l === cur || (p.kind === "perf" && l < cur) || S.coins < price;
            if (b.disabled && S.coins < price && l > cur) b.classList.add("is-poor");
            b.title = p.levels[l - 1];
            const prev = () => { const t = Object.assign({}, tuneOf(car.id), { [p.id]: l }); renderStats(t); };
            b.addEventListener("pointerenter", prev); b.addEventListener("focus", prev);
            b.addEventListener("pointerleave", () => renderStats()); b.addEventListener("blur", () => renderStats());
            b.addEventListener("click", () => buyPart(p, l));
            lv.append(b);
        });
        row.append(name, lv); box.append(row);
    });
    renderStats();
}
document.querySelectorAll("#ws [data-tab]").forEach((b) => b.addEventListener("click", () => { if (WS.preview) cancelPaint(); WS.tab = b.dataset.tab; renderWorkshop(); }));
$("wsExit").addEventListener("click", () => { if (WS.preview) cancelPaint(); closeWorkshop(); });
$("wsSkip").addEventListener("click", () => Anim.finishAll());

// ---------- zakup i animacja montażu ----------
function partMeshFor(p) { // umowna bryła części osiągów, która „wjeżdża” pod auto
    const m = new THREE.MeshStandardMaterial({ color: p.id === "turbo" ? "#C9CED6" : p.id === "tyres" ? "#16181D" : p.id === "brakes" ? "#E5484D" : "#8A919C", metalness: 0.7, roughness: 0.35, emissive: "#3A2A10", emissiveIntensity: 0.3 });
    if (p.id === "turbo") return new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.14, 10, 20), m);
    if (p.id === "tyres") return new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.14, 10, 20), m);
    if (p.id === "brakes") return new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 20), m);
    if (p.id === "suspension") { const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 6, 14), m); t.rotation.x = Math.PI / 2; t.position.y = i * 0.1; g.add(t); } return g; }
    if (p.id === "armor") return new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 1.6), m);
    return new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.6), m);
}
function sparkBurst(x, y, z, n) {
    if (reduceMotion.matches) return;
    let k = 0;
    WS.sparks.forEach((s) => { if (k >= n || s.life > 0) return; k++; s.life = 0.5 + Math.random() * 0.4; s.s.position.set(x, y, z); s.vx = (Math.random() - 0.5) * 6; s.vy = 1 + Math.random() * 4; s.vz = (Math.random() - 0.5) * 6; s.s.visible = true; });
}
async function buyPart(p, lvl) {
    const car = carSpec(), price = partPrice(car, p, lvl);
    if (WS.busy || S.coins < price) return;
    S.coins -= price;
    const before = Object.assign({}, tuneOf(car.id));
    tuneOf(car.id)[p.id] = lvl;
    refreshCar(); save();
    WS.busy = true; $("wsSkip").hidden = false; renderWorkshop();
    const s = car.shape, liftH = 0.9;
    // 1) podnośnik unosi auto
    await Anim.tween({ dur: 0.6, ease: "inOut", onUpdate: (k) => { WS.lift.position.y = k * liftH; WS.car.position.y = WS.lift.position.y; } });
    // 2) część dolatuje do punktu montażu
    let part, to;
    if (p.kind === "look" && p.id === "spoiler") { part = spoilerMesh(s, lvl, WS.car.userData.paint); to = new THREE.Vector3(0, 0, 0); }
    else if (p.kind === "look" && p.id === "neon") { part = neonMesh(s, NEON_COLORS[lvl - 1]); to = new THREE.Vector3(0, 0, 0); }
    else if (p.kind === "look" && p.id === "rims") { part = wheelMesh(s.WR, lvl, 1, false); to = new THREE.Vector3(s.W / 2, s.WR, s.axF); }
    else if (p.kind === "look") { part = null; }
    else { part = partMeshFor(p); to = new THREE.Vector3(0, s.ride + 0.25, p.id === "brakes" || p.id === "tyres" ? s.axF : p.id === "turbo" || p.id === "engine" ? s.axF * 0.6 : 0); }
    if (part) {
        const from = new THREE.Vector3(3.2, 1.6, to.z + 1.5);
        WS.car.add(part);
        part.position.copy(from);
        await Anim.tween({ dur: 0.75, ease: "outBack", onUpdate: (k) => { part.position.lerpVectors(from, to, k); part.rotation.y = (1 - k) * 2.5; } });
        const wp = WS.car.localToWorld(to.clone());
        sparkBurst(wp.x, wp.y, wp.z, 26);
        Anim.tween({ dur: 0.35, ease: "out", onUpdate: (k) => { WS.flash.position.copy(wp); WS.flash.intensity = (1 - k) * 14; } });
        if (p.kind === "perf") await Anim.tween({ dur: 0.25, onUpdate: (k) => part.scale.setScalar(1 - k * 0.999) });
        else await Anim.wait(0.15);
    } else if (p.id === "low") {
        const b = WS.car.userData.body, y0 = b.position.y, y1 = -lvl * 0.02;
        await Anim.tween({ dur: 0.5, onUpdate: (k) => { b.position.y = lerp(y0, y1, k); } });
        sparkBurst(0, WS.car.position.y + 0.2, 0, 14);
    }
    // 3) model z nową częścią, auto opada ze sprężystym ugięciem
    wsBuildCar();
    WS.car.position.y = liftH;
    await Anim.spring({ from: liftH, to: 0, zeta: 0.38, omega: 9, onUpdate: (y) => { WS.lift.position.y = Math.max(0, y); WS.car.position.y = y; } });
    WS.busy = false; $("wsSkip").hidden = true;
    message("Zamontowano: " + p.name + " · " + p.levels[lvl - 1], "good");
    renderWorkshop();
    renderStats(); animateStatsFrom(before);
}
function animateStatsFrom(before) { // paski płynnie przechodzą z „przed” do „po”
    if (reduceMotion.matches) return;
    const a = effSpec(S.car, before);
    document.querySelectorAll("#wsStats .ws-stat").forEach((row, i) => {
        const [, , max, get] = STATS[i], base = row.querySelector(".ws-base"), to = base.style.width;
        base.style.transition = "none"; base.style.width = clamp(get(a) / max * 100, 0, 100) + "%";
        void base.offsetWidth; base.style.transition = ""; base.style.width = to;
    });
}

// ---------- lakiernia ----------
function renderPaint(box) {
    const car = carSpec(), look = lookOf(car.id), pv = WS.preview || { color: look.color, finish: look.finish || "gloss", accent: look.accent || "" };
    const price = Math.round(PAINT_PRICE * carClass(car) / 5) * 5;
    const sw = (label, colors, cur, on) => {
        const wrapEl = document.createElement("div"); wrapEl.className = "ws-paint";
        wrapEl.append(Object.assign(document.createElement("p"), { className: "ws-label", textContent: label }));
        const grid = document.createElement("div"); grid.className = "ws-swatches";
        colors.forEach((c) => {
            const b = Object.assign(document.createElement("button"), { type: "button", className: "ws-swatch" + (c === cur ? " is-on" : "") + (c ? "" : " is-none") });
            b.style.background = c || "transparent"; b.setAttribute("aria-label", c || "bez drugiego koloru"); b.setAttribute("aria-pressed", String(c === cur));
            b.addEventListener("click", () => on(c)); grid.append(b);
        });
        wrapEl.append(grid); return wrapEl;
    };
    box.append(sw("Kolor nadwozia", PAINTS, pv.color.toUpperCase(), (c) => previewPaint({ color: c })));
    const custom = document.createElement("label"); custom.className = "ws-custom";
    const inp = Object.assign(document.createElement("input"), { type: "color", value: pv.color });
    inp.addEventListener("input", () => previewPaint({ color: inp.value.toUpperCase() }));
    custom.append("Własny kolor ", inp); box.append(custom);
    const fin = document.createElement("div"); fin.className = "ws-paint";
    fin.append(Object.assign(document.createElement("p"), { className: "ws-label", textContent: "Wykończenie" }));
    const seg = document.createElement("div"); seg.className = "ws-seg"; seg.setAttribute("role", "group");
    Object.entries(FINISHES).forEach(([id, f]) => { const b = Object.assign(document.createElement("button"), { type: "button", textContent: f.name }); b.setAttribute("aria-pressed", String(pv.finish === id)); b.addEventListener("click", () => previewPaint({ finish: id })); seg.append(b); });
    fin.append(seg); box.append(fin);
    box.append(sw("Dach i słupki", ["", "#0A0A0C", "#F2F2F2", "#B8BCC4", "#E5484D", "#F5A524", "#3E63DD", "#30A46C"], (pv.accent || "").toUpperCase(), (c) => previewPaint({ accent: c })));
    const changed = WS.preview && (pv.color !== look.color || pv.finish !== (look.finish || "gloss") || (pv.accent || "") !== (look.accent || ""));
    const row = document.createElement("div"); row.className = "card-links";
    const buy = Object.assign(document.createElement("button"), { type: "button", className: "btn btn-primary btn-sm", textContent: "Lakieruj · " + price + " monet" });
    buy.disabled = !changed || S.coins < price || WS.busy;
    buy.addEventListener("click", () => buyPaint(price));
    const undo = Object.assign(document.createElement("button"), { type: "button", className: "btn btn-secondary btn-sm", textContent: "Cofnij podgląd" });
    undo.disabled = !changed || WS.busy; undo.addEventListener("click", cancelPaint);
    row.append(buy, undo); box.append(row);
    if (WS.unseen && stars() > 0) box.append(Object.assign(document.createElement("p"), { className: "ws-note", textContent: "Wjechałeś niezauważony: nowy lakier obniży poziom poszukiwania o 2 gwiazdki." }));
}
function previewPaint(ch) {
    if (WS.busy) return;
    const look = lookOf(S.car);
    const before = WS.preview || { color: look.color, finish: look.finish || "gloss", accent: look.accent || "" };
    WS.preview = Object.assign({}, before, ch);
    if ((WS.preview.accent || "") !== (before.accent || "") || !WS.car.userData.paint) wsBuildCar(WS.preview);
    else { const ud = WS.car.userData; ud.paint.color.set(WS.preview.color); applyFinish(ud.paint, WS.preview.finish); if (ud.accent !== ud.paint) applyFinish(ud.accent, WS.preview.finish); }
    renderWorkshop();
}
function cancelPaint() { WS.preview = null; wsBuildCar(); renderWorkshop(); }
async function buyPaint(price) {
    if (WS.busy || !WS.preview || S.coins < price) return;
    const look = lookOf(S.car), oldColor = look.color, pv = WS.preview;
    S.coins -= price;
    S.look[S.car] = Object.assign({}, look, { color: pv.color, finish: pv.finish, accent: pv.accent });
    WS.painted = true; WS.busy = true; WS.preview = null; save(); renderWorkshop();
    wsBuildCar(Object.assign({}, S.look[S.car], { color: oldColor }));
    const mat = WS.car.userData.paint, L = carSpec().shape.L;
    // fala koloru: od tyłu do przodu (shader na materiale lakieru)
    const u = { uOld: { value: new THREE.Color(oldColor) }, uNew: { value: new THREE.Color(pv.color) }, uProg: { value: -0.15 }, uL: { value: L } };
    mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, u);
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vLz;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLz = position.z;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vLz; uniform vec3 uOld; uniform vec3 uNew; uniform float uProg; uniform float uL;")
            .replace("vec4 diffuseColor = vec4( diffuse, opacity );", "float wv = smoothstep(uProg - 0.06, uProg + 0.06, vLz / uL + 0.5); vec4 diffuseColor = vec4( mix(uNew, uOld, wv), opacity );");
    };
    mat.customProgramCacheKey = () => "paintwave";
    mat.needsUpdate = true;
    let mistT = 0;
    await Anim.tween({ dur: 1.6, ease: "inOut", onUpdate: (k) => {
        u.uProg.value = -0.15 + k * 1.3;
        mistT -= 1 / 60;
        if (mistT <= 0 && !reduceMotion.matches) { // mgiełka lakieru na froncie fali
            mistT = 0.05;
            const m = WS.mist.find((x) => x.life <= 0); if (m) { m.life = 0.7; m.s.material.color.set(pv.color); m.s.position.set((Math.random() - 0.5) * 2.4, WS.car.position.y + 0.4 + Math.random(), (u.uProg.value - 0.5) * L); m.s.visible = true; }
        }
    } });
    wsBuildCar();
    WS.busy = false;
    message("Nowy lakier: " + FINISHES[pv.finish].name.toLowerCase(), "good");
    renderWorkshop();
}

// ---------- pętla warsztatu ----------
function updateWorkshop(dt) {
    if (!WS.drag && !reduceMotion.matches) WS.angle += dt * 0.18;
    const c = WS.cam, t = new THREE.Vector3(0, 0.75 + WS.car.position.y * 0.6, 0);
    c.position.set(Math.sin(WS.angle) * Math.cos(WS.pitch) * WS.dist, t.y + Math.sin(WS.pitch) * WS.dist, Math.cos(WS.angle) * Math.cos(WS.pitch) * WS.dist);
    c.lookAt(t);
    WS.sparks.forEach((s) => { if (s.life <= 0) return; s.life -= dt; s.vy -= 9.8 * dt; s.s.position.x += s.vx * dt; s.s.position.y = Math.max(0.02, s.s.position.y + s.vy * dt); s.s.position.z += s.vz * dt; s.s.material.opacity = Math.min(1, s.life * 2); if (s.life <= 0) s.s.visible = false; });
    WS.mist.forEach((m) => { if (m.life <= 0) return; m.life -= dt; m.s.scale.setScalar(0.6 + (0.7 - m.life) * 2.5); m.s.material.opacity = Math.max(0, m.life * 0.7); if (m.life <= 0) m.s.visible = false; });
    if (WS.car.userData.neon) WS.car.userData.neon.userData.glow.material.opacity = 0.6 + Math.sin(performance.now() / 400) * 0.12;
    WS.car.userData.wheels.forEach((w) => { if (w.front) w.holder.rotation.y = Math.sin(performance.now() / 1400) * 0.25; });
}
// obrót kamery przeciąganiem
canvas.addEventListener("pointerdown", (e) => {
    if (state !== "workshop") return;
    if (WS.busy) { Anim.finishAll(); return; }
    WS.drag = { x: e.clientX, y: e.clientY, a: WS.angle, p: WS.pitch };
    canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
    if (!WS.drag || state !== "workshop") return;
    WS.angle = WS.drag.a - (e.clientX - WS.drag.x) * 0.008;
    WS.pitch = clamp(WS.drag.p + (e.clientY - WS.drag.y) * 0.005, 0.05, 1.1);
});
["pointerup", "pointercancel"].forEach((ev) => canvas.addEventListener(ev, () => { WS.drag = null; }));
canvas.addEventListener("wheel", (e) => { if (state !== "workshop") return; e.preventDefault(); WS.dist = clamp(WS.dist + e.deltaY * 0.004, 5, 11); }, { passive: false });
