// Autostrada — monety, kanistry, zlecenia (legalne i szemrane) oraz nawigacja: kolumna celu i strzałka nad autem.

const FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
let spin = 0;
function updatePickups(dt) {
    spin += dt * 2.4;
    const st = cs(), car = EC;
    coins.forEach((c, k) => {
        if (!c.alive) { c.timer -= dt; if (c.timer <= 0) c.alive = true; }
        else if (Math.abs(P.x - c.x) < 3 && Math.abs(P.z - c.z) < 3 && Math.hypot(P.x - c.x, P.z - c.z) < 2.6) { c.alive = false; c.timer = 60; S.coins += 1; coinGain(1); }
        q4.setFromAxisAngle(UP, spin + k).multiply(FLIP);
        m4.compose(p3.set(c.x, 1.2 + Math.sin(spin * 1.5 + k) * 0.15, c.z), q4, c.alive ? s3.set(1, 1, 1) : s3.set(0, 0, 0));
        coinMesh.setMatrixAt(k, m4);
    });
    coinMesh.instanceMatrix.needsUpdate = true;
    cans.forEach((c, k) => {
        if (!c.alive) { c.timer -= dt; if (c.timer <= 0) c.alive = true; }
        else if (Math.hypot(P.x - c.x, P.z - c.z) < 2.8) {
            c.alive = false; c.timer = 90;
            const add = Math.min(15, car.tank - st.fuel);
            st.fuel += add; message("Kanister: +" + Math.round(add) + " L paliwa", "good");
        }
        m4.compose(p3.set(c.x, 0.6, c.z), q4.setFromAxisAngle(UP, spin * 0.5 + k), c.alive ? s3.set(1, 1, 1) : s3.set(0, 0, 0));
        canMesh.setMatrixAt(k, m4);
    });
    canMesh.instanceMatrix.needsUpdate = true;
}

// ---------- znaczniki: kolumna celu i strzałka ----------
let job = null, offers = null, confirmShady = false, waypoint = null, beam = null, arrow = null;
const SHADY = [
    { id: "paczka", name: "Nieoznakowana paczka", mult: 2.6, risk: "średnie", p: 0.3, time: 1 },
    { id: "auto", name: "Odstawienie auta", mult: 3.6, risk: "wysokie", p: 0.5, time: 1.1 },
    { id: "szybki", name: "Szybki kurs bez pytań", mult: 2.0, risk: "niskie", p: 0.15, time: 0.75 }
];
function makeJobMarkers() {
    beam = new THREE.Group();
    const colMat = new THREE.MeshBasicMaterial({ color: "#FFD54A", transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
    const col = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 70, 24, 1, true), colMat);
    col.position.y = 35;
    const ringMat = new THREE.MeshBasicMaterial({ color: "#FFD54A", transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(5.5, 6.5, 40), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.1;
    beam.add(col, ring); beam.visible = false; beam.userData = { colMat, ringMat }; scene.add(beam);
    // płaska strzałka nad autem: grot wzdłuż +z, lekko uniesiona w stronę kamery, żeby było widać kształt
    const sh = new THREE.Shape();
    sh.moveTo(0, 1.1); sh.lineTo(0.85, 0.05); sh.lineTo(0.32, 0.05); sh.lineTo(0.32, -0.9); sh.lineTo(-0.32, -0.9); sh.lineTo(-0.32, 0.05); sh.lineTo(-0.85, 0.05); sh.closePath();
    const arrowMat = new THREE.MeshStandardMaterial({ color: "#FFD54A", emissive: "#FFB800", emissiveIntensity: 0.7 });
    const shape = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: false }), arrowMat);
    shape.rotation.x = Math.PI / 2 - 0.55;
    arrow = new THREE.Group(); arrow.add(shape); arrow.visible = false; arrow.userData = { mat: arrowMat }; scene.add(arrow);
}
function markerColor(c) { beam.userData.colMat.color.set(c); beam.userData.ringMat.color.set(c); arrow.userData.mat.color.set(c); arrow.userData.mat.emissive.set(c); }

// ---------- oferty zleceń ----------
function jobSpot() {
    let spot = null, d = 0, tries = 0;
    do { spot = randomRoadSpot(); d = spot ? Math.hypot(spot.x - P.x, spot.z - P.z) : 0; } while ((!spot || d < 220 || d > 900) && ++tries < 40);
    return spot ? { x: spot.x, z: spot.z, d } : null;
}
function makeOffers() {
    const a = jobSpot(), b = jobSpot();
    if (!a || !b) { offers = null; return; }
    const sh = SHADY[Math.floor(Math.random() * SHADY.length)];
    offers = [
        { x: a.x, z: a.z, reward: Math.round(15 + a.d / 18), time: Math.round(a.d / 11 + 25), name: PLACES[Math.floor(Math.random() * PLACES.length)], shady: null },
        { x: b.x, z: b.z, reward: Math.round((15 + b.d / 18) * sh.mult / 5) * 5, time: Math.round((b.d / 11 + 25) * sh.time), name: SHADY_PLACES[Math.floor(Math.random() * SHADY_PLACES.length)], shady: sh }
    ];
}
function takeJob(o) {
    job = Object.assign({}, o, { left: o.time, roll: 20 });
    offers = null; confirmShady = false; waypoint = null;
    beam.position.set(job.x, 0, job.z); beam.visible = true; arrow.visible = true;
    markerColor(job.shady ? "#FF5C7A" : "#FFD54A");
    message((job.shady ? "Szemrany kurs: " : "Nowe zlecenie: ") + job.name, job.shady ? "bad" : "good");
    if (job.shady) shadyRoll("Ktoś widział, jak odbierasz ładunek. Policja cię szuka!");
    renderJob();
    if (state !== "run") start();
}
function shadyRoll(text) { if (job && job.shady && S.heat < 1 && Math.random() < job.shady.p) policeAlert(1, text); }
function hideJob() { job = null; if (!waypoint) { beam.visible = false; arrow.visible = false; } renderJob(); }
function endJob(ok) {
    if (ok) { S.coins += job.reward; S.jobs += 1; message("Dostarczone! +" + job.reward + " monet", "good"); }
    else message("Za późno — zlecenie przepadło", "bad");
    hideJob(); save();
}
function loseCargo() { if (job && job.shady) { job = null; hideJob(); } }
function updateJob(dt) {
    if (!job) return;
    job.left -= dt;
    const d = Math.hypot(job.x - P.x, job.z - P.z);
    if (d < 7 && Math.abs(P.speed) < 6) { endJob(true); return; }
    if (job.left <= 0) { endJob(false); return; }
    if (job.shady) { job.roll -= dt; if (job.roll <= 0) { job.roll = 20; shadyRoll("Patrol zauważył podejrzane auto. Policja cię szuka!"); } }
    const t = $("hTask"), s = Math.max(0, Math.ceil(job.left));
    t.hidden = false;
    t.textContent = job.name + " · " + (d >= 1000 ? (d / 1000).toFixed(1).replace(".", ",") + " km" : Math.round(d) + " m") +
        " · " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") + " · " + job.reward + " monet";
}
// nawigacja do punktu (start wyścigu, garaż, warsztat)
function setWaypoint(x, z, label) {
    waypoint = { x, z, label };
    if (!job) { beam.position.set(x, 0, z); beam.visible = true; arrow.visible = true; markerColor("#7AE7FF"); }
    message("Wyznaczono trasę: " + label);
    if (state !== "run") start();
}
function updateGuide() {
    const gate = raceGuide();          // wyscigi.js: następna bramka
    const tgt = gate || job || waypoint;
    if (waypoint && !job && Math.hypot(waypoint.x - P.x, waypoint.z - P.z) < 14) { waypoint = null; beam.visible = false; }
    if (!tgt) { arrow.visible = false; return; }
    if (gate) markerColor("#7AE7FF");
    arrow.visible = true;
    arrow.position.set(P.x, 3.3 + carSpec().shape.roof * 0.6, P.z);
    arrow.rotation.y = Math.atan2(tgt.x - P.x, tgt.z - P.z);
    if (beam.visible) beam.children[1].scale.setScalar(1 + Math.sin(performance.now() / 300) * 0.06);
}

// ---------- panel zleceń ----------
function offerRow(o) {
    const row = document.createElement("div"); row.className = "offer" + (o.shady ? " is-shady" : "");
    const d = Math.hypot(o.x - P.x, o.z - P.z);
    const text = Object.assign(document.createElement("div"), { className: "offer-text" });
    text.append(Object.assign(document.createElement("b"), { textContent: o.shady ? o.shady.name : "Kurs: " + o.name }),
        Object.assign(document.createElement("span"), { textContent: (d / 1000).toFixed(1).replace(".", ",") + " km · " + Math.floor(o.time / 60) + ":" + String(o.time % 60).padStart(2, "0") + (o.shady ? " · ryzyko policji: " + o.shady.risk : " · legalnie") }));
    const btn = Object.assign(document.createElement("button"), { type: "button", className: "btn btn-sm " + (o.shady ? "btn-secondary" : "btn-primary"), textContent: "Weź · " + o.reward + " monet" });
    btn.addEventListener("click", () => { if (o.shady) { confirmShady = true; renderJob(); } else takeJob(o); });
    row.append(text, btn);
    return row;
}
function renderJob() {
    const box = $("jobOffers"); box.textContent = "";
    if (job) {
        $("jobText").textContent = "";
        $("jobText").append(job.shady ? "Przewieź ładunek do: " : "Dowieź paczkę do: ", Object.assign(document.createElement("b"), { textContent: job.name }),
            ". Nagroda: ", Object.assign(document.createElement("b"), { textContent: job.reward + " monet" }), ". Zatrzymaj się w kręgu" + (job.shady ? " i nie daj się złapać." : "."));
        $("jobBtn").hidden = false; $("jobBtn").textContent = "Anuluj zlecenie";
        $("jobLabel").textContent = job.shady ? "szemrane" : "w drodze";
        return;
    }
    $("hTask").hidden = true; $("jobBtn").hidden = true;
    $("jobLabel").textContent = "kurier";
    if (!offers && G) makeOffers();
    if (!offers) { $("jobText").textContent = "Brak zleceń w okolicy."; return; }
    if (confirmShady) {
        const o = offers[1];
        $("jobText").textContent = "";
        $("jobText").append("Ten kurs jest wart ", Object.assign(document.createElement("b"), { textContent: o.reward + " monet" }),
            ", ale ryzyko, że zainteresuje się tobą policja, jest " + o.shady.risk + " (" + Math.round(o.shady.p * 100) + "% przy odbiorze i co 20 s jazdy). Przyjmujesz?");
        const row = document.createElement("div"); row.className = "card-links";
        const yes = Object.assign(document.createElement("button"), { type: "button", className: "btn btn-primary btn-sm", textContent: "Przyjmuję" });
        const no = Object.assign(document.createElement("button"), { type: "button", className: "btn btn-secondary btn-sm", textContent: "Wróć" });
        yes.addEventListener("click", () => takeJob(o)); no.addEventListener("click", () => { confirmShady = false; renderJob(); });
        row.append(yes, no); box.append(row);
        return;
    }
    $("jobText").textContent = "Legalny kurs jest bezpieczny. Szemrany płaci kilka razy więcej, ale może ściągnąć policję.";
    offers.forEach((o) => box.append(offerRow(o)));
}
$("jobBtn").addEventListener("click", () => { if (job) { const sh = job.shady; hideJob(); message(sh ? "Ładunek porzucony" : "Zlecenie anulowane"); } });
