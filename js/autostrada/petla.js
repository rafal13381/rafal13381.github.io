// Autostrada — pętla gry, pauza, start i inicjalizacja.

function resize() {
    const r = wrap.getBoundingClientRect();
    if (!r.width) return;
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
    if (WS.cam) { WS.cam.aspect = camera.aspect; WS.cam.updateProjectionMatrix(); }
    renderOnce();
}
function renderOnce() {
    if (state === "workshop") { updateWorkshop(0); renderer.render(WS.scene, WS.cam); return; }
    syncScene(0); updateCamera(0, true); updateGuide(); drawMinimap(); hud(); renderer.render(scene, camera);
}

let prev = null, saveTimer = 0, shopTimer = 0, ready = true;
const FPS = { t: 0, frames: 0, low: 0 };
function loop(now) {
    if (state === "pause" || state === "ready") return;
    const dt = prev == null ? 0 : Math.max(0, Math.min((now - prev) / 1000, 0.05));
    prev = now;
    Anim.update(dt);
    if (state === "workshop") { updateWorkshop(dt); setText("wsCoins", fmt(S.coins)); renderer.render(WS.scene, WS.cam); requestAnimationFrame(loop); return; }
    if (state === "menu") { renderer.render(scene, camera); requestAnimationFrame(loop); return; }
    S.stats.time += dt; gameTime += dt;
    updatePlayer(dt);
    updateTraffic(dt);
    updatePickups(dt);
    updateJob(dt);
    updateRace(dt);
    updateDrift(dt);
    updatePolice(dt);
    updateCones(dt);
    updatePrompt();
    updateGuide();
    syncScene(dt);
    updateCamera(dt);
    drawMinimap();
    hud();
    renderer.render(scene, camera);
    // adaptacyjne efekty: przy długim spadku FPS poniżej 40 wyłącz dym
    FPS.t += dt; FPS.frames++;
    if (FPS.t > 1) { const f = FPS.frames / FPS.t; FPS.low = f < 40 ? FPS.low + 1 : 0; fxLow = FPS.low >= 3 || (fxLow && f < 50); FPS.t = 0; FPS.frames = 0; }
    saveTimer += dt; shopTimer += dt;
    if (saveTimer > 3) { saveTimer = 0; storePosition(); save(); }
    if (shopTimer > 1) { shopTimer = 0; if (S.coins !== shopCoins) renderShop(); }
    requestAnimationFrame(loop);
}
function start() {
    if (state === "run" || state === "workshop" || state === "menu") return;
    if (ready) { applyStartChoice(); ready = false; $("startPick").hidden = true; }
    state = "run";
    overlay.hidden = true;
    $("pauseBtn").disabled = false; $("pauseBtn").textContent = "Pauza";
    prev = null;
    requestAnimationFrame(loop);
}
function pause() {
    if (state !== "run") return;
    state = "pause";
    Object.keys(keys).forEach((k) => { keys[k] = false; });
    storePosition(); save();
    $("pauseBtn").textContent = "Wznów";
    $("ovTitle").textContent = "Pauza";
    $("ovText").textContent = "Postęp jest zapisany. Naciśnij Enter albo przycisk, żeby jechać dalej.";
    $("startBtn").textContent = "Wznów jazdę";
    $("startPick").hidden = true;
    overlay.hidden = false;
}
$("startBtn").addEventListener("click", start);
$("pauseBtn").addEventListener("click", () => (state === "run" ? pause() : start()));
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
window.addEventListener("pagehide", () => { storePosition(); save(); });

// ---------- start ----------
initSkids();
initSmoke();
buildWorld();
makeJobMarkers();
placePlayerMesh();
loadPosition();
renderShop();
renderJob();
renderStartSelect();
updateCamera(0, true);
if (S.notice === "maps") {
    $("ovTitle").textContent = "Nowe mapy";
    $("ovText").textContent = "Mapy zostały przebudowane: zakręty, ronda, mosty i nowe dzielnice. Twoje monety i auta czekają — zaczynasz przy stacji. Nowość: warsztat, wyścigi, drift, garaże i szemrane zlecenia.";
    $("startBtn").textContent = "Jedź";
    S.notice = ""; save();
} else if (S.km > 0.05) {
    $("ovTitle").textContent = "Witaj z powrotem";
    $("ovText").textContent = "Masz " + fmt(S.coins) + " monet i " + S.km.toFixed(1).replace(".", ",") + " km na liczniku." + (stars() ? " Policja wciąż cię szuka." : "");
    $("startBtn").textContent = "Jedź dalej";
}
if (window.ResizeObserver) new ResizeObserver(resize).observe(wrap); else window.addEventListener("resize", resize);
resize();
AS.state = () => ({ S, P, G, races, zones, garageSites, workshops, stations, traffic, POL, RACE, D, challenge, WS });
