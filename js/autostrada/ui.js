// Autostrada — sterowanie (klawiatura, przyciski dotykowe) i panele strony: salon aut, mapy, garaże, wyścigi.

const keys = { left: false, right: false, gas: false, brake: false, hand: false };
const KEYMAP = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right",
    ArrowUp: "gas", w: "gas", W: "gas", ArrowDown: "brake", s: "brake", S: "brake", " ": "hand" };
const inField = (e, sel) => (e.target && e.target.closest ? e.target.closest(sel) : null);
document.addEventListener("keydown", (e) => {
    if (inField(e, "input, textarea, select") || e.metaKey || e.ctrlKey || e.altKey) return;
    if (state === "workshop") { if (e.key === "Escape") { e.preventDefault(); if (WS.busy) Anim.finishAll(); else closeWorkshop(); } return; }
    if (state === "menu") { if (e.key === "Escape") { e.preventDefault(); closeSheet(); } return; }
    if (e.key === "Enter" && state !== "run") { if (!inField(e, "button, a")) { e.preventDefault(); start(); } return; }
    if (e.key === "p" || e.key === "P" || e.key === "Escape") { if (state === "run") pause(); else if (state === "pause") start(); return; }
    if (state !== "run") return;
    if (e.key === "e" || e.key === "E") { const b = $("prompt").querySelector("button:not(:disabled)"); if (b && !$("prompt").hidden) b.click(); return; }
    if (e.key === "r" || e.key === "R") { if (raceActive()) raceAbort("Wyścig przerwany"); else toRoad(); return; }
    if (e.key === "c" || e.key === "C") { camMode = (camMode + 1) % CAMS.length; return; }
    const k = KEYMAP[e.key];
    if (!k) return;
    if (k === "hand" && inField(e, "button, a")) return;
    e.preventDefault();
    keys[k] = true;
});
document.addEventListener("keyup", (e) => { const k = KEYMAP[e.key]; if (k) keys[k] = false; });
document.querySelectorAll("[data-ctrl]").forEach((b) => {
    const k = b.dataset.ctrl;
    const down = (e) => { e.preventDefault(); if (state !== "run") return; b.classList.add("is-down"); keys[k] = true; };
    const up = () => { b.classList.remove("is-down"); keys[k] = false; };
    b.addEventListener("pointerdown", down);
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => b.addEventListener(ev, up));
    b.addEventListener("contextmenu", (e) => e.preventDefault());
});

// ---------- panele ----------
function shopItem(icon, title, sub, price, selected, disabled, onClick) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "upgrade" + (selected ? " is-selected" : ""); b.disabled = disabled;
    const ico = Object.assign(document.createElement("span"), { className: "row-ico" }); ico.setAttribute("aria-hidden", "true"); ico.appendChild(icon);
    const text = Object.assign(document.createElement("span"), { className: "row-text" });
    text.append(Object.assign(document.createElement("span"), { className: "row-title", textContent: title }), Object.assign(document.createElement("span"), { className: "row-sub", textContent: sub }));
    const p = Object.assign(document.createElement("span"), { className: "price" + (price.cls ? " " + price.cls : ""), textContent: price.text });
    b.append(ico, text, p);
    b.addEventListener("click", onClick);
    return b;
}
function swatch(bg) { return Object.assign(document.createElement("span"), { className: "swatch-car", style: "background:" + bg }); }
let shopCoins = -1;
function renderShop() {
    const g = $("garage"); g.textContent = "";
    const full = S.cars.length >= carSlots();
    $("carSlots").textContent = S.cars.length + " / " + carSlots() + " miejsc";
    CARS.forEach((c) => {
        const owned = S.cars.includes(c.id), sel = S.car === c.id, parked = S.parked[c.id];
        const sub = Math.round(c.vmax) + " km/h · " + (c.drive === "rwd" ? "napęd na tył" : c.drive === "awd" ? "4×4" : "napęd na przód") + " · bak " + c.tank + " L" + (c.drift ? " · drift" : "") + (c.offroad ? " · teren" : "") + ". " +
            (!owned && full ? "Brak miejsca — kup garaż." : parked ? "Stoi w garażu." : c.desc);
        g.appendChild(shopItem(swatch(owned ? lookOf(c.id).color : c.color), c.name, sub,
            sel ? { text: "Jedziesz", cls: "is-on" } : owned ? { text: "Wybierz", cls: "is-owned" } : { text: fmt(c.price) + " monet" },
            sel, sel || (!owned && (S.coins < c.price || full)) || raceActive() || state === "workshop" || state === "menu", () => {
                if (!owned) {
                    if (S.cars.length >= carSlots()) { message("Brak miejsca — kup garaż", "bad"); return; }
                    S.coins -= c.price; S.cars.push(c.id); S.carState[c.id] = { fuel: c.tank, dmg: 0 }; lookOf(c.id); message("Kupiono: " + c.name, "good");
                }
                delete S.parked[c.id];
                S.car = c.id; placePlayerMesh(); save(); renderShop(); renderOnce();
            }));
    });
    const m = $("maps"); m.textContent = "";
    MAPS.forEach((mp) => {
        const owned = S.maps.includes(mp.id), sel = S.map === mp.id;
        m.appendChild(shopItem(swatch("linear-gradient(135deg," + mp.sky + " 50%," + mp.ground + " 50%)"), mp.name, mp.desc,
            sel ? { text: "Tutaj", cls: "is-on" } : owned ? { text: "Jedź", cls: "is-owned" } : { text: fmt(mp.price) + " monet" },
            sel, sel || (!owned && S.coins < mp.price) || raceActive() || state === "workshop" || state === "menu", () => {
                if (!owned) { S.coins -= mp.price; S.maps.push(mp.id); message("Odblokowano: " + mp.name, "good"); }
                changeMap(mp.id);
            }));
    });
    renderGarages();
    renderRaces();
    if (state !== "run" || !job) renderJob();
    shopCoins = S.coins;
}
function changeMap(id) {
    storePosition();
    raceAbort(); cancelChallenge(); hideJob(); offers = null; waypoint = null;
    if (stars() > 0) { S.heat = 0; message("Nowa mapa — policja tu cię nie zna"); }
    S.map = id;
    buildWorld(); placePlayerMesh(); loadPosition(); resetSkids(); updateCamera(0, true); save();
    renderShop(); renderOnce();
    if (state === "run") pause();
    $("ovTitle").textContent = mapSpec().name;
    $("ovText").textContent = mapSpec().desc + " Wybierz, gdzie zacząć.";
    $("startBtn").textContent = "Jedź";
    renderStartSelect(); ready = true;
}
$("resetBtn").addEventListener("click", () => {
    if (!window.confirm("Usunąć cały postęp w grze Autostrada? Monety, auta, tuning, garaże i rekordy przepadną.")) return;
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    location.reload();
});
