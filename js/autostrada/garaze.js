// Autostrada — garaże: zakup, miejsca na auta, zmiana auta na miejscu, darmowy serwis po postoju, kryjówka, miejsce startu.

const PARK_FREE = 120; // sekundy postoju w garażu dające darmowy serwis
function garagePrompt(slow) {
    const g = inGarage(P.x, P.z);
    if (!g || !slow) return false;
    if (!S.garages.includes(g.id)) {
        const poor = S.coins < g.price;
        return setPrompt("gbuy" + g.id + poor, ["Garaż na sprzedaż · " + g.name, "Daje 2 miejsca na auta, darmowy serwis i kryjówkę przed policją."],
            [{ label: "Kup (" + fmt(g.price) + " monet)", disabled: poor, run: () => buyGarage(g) }]);
    }
    return setPrompt("gown" + g.id, ["Twój garaż · " + g.name, "Zmień auto, zostaw je na serwis albo przeczekaj pościg."], [{ label: "Wjedź do garażu", run: () => openGarage(g) }]);
}
function buyGarage(g) {
    if (S.garages.includes(g.id) || S.coins < g.price) return;
    S.coins -= g.price; S.garages.push(g.id);
    paintGarage(g);
    message("Kupiono garaż: " + g.name + " · miejsca na auta: " + carSlots(), "good");
    save(); renderShop();
}

// ---------- arkusz garażu (nad planszą) ----------
let sheetGarage = null;
function openGarage(g) {
    if (stars() > 0) {
        if (policeSeesPlayer()) { message("Widzą cię — zgub ich najpierw", "bad"); return; }
        policeClear("Schowałeś się w garażu — policja zgubiła trop");
    }
    sheetGarage = g;
    state = "menu";
    Object.keys(keys).forEach((k) => { keys[k] = false; });
    P.vx = P.vz = P.w = 0;
    renderGarageSheet(); renderShop();
    $("sheet").hidden = false;
    $("sheetClose").focus();
}
function closeSheet() {
    $("sheet").hidden = true; sheetGarage = null;
    if (state === "menu") { state = "pause"; start(); renderShop(); }
}
function renderGarageSheet() {
    const g = sheetGarage, box = $("sheetBody");
    $("sheetTitle").textContent = "Garaż · " + g.name;
    $("sheetSub").textContent = "Miejsca na auta: " + S.cars.length + " / " + carSlots() + ". Auto zostawione tu na co najmniej 2 minuty jazdy dostaje darmowe tankowanie i naprawę.";
    box.textContent = "";
    S.cars.forEach((id) => {
        const c = CARS.find((x) => x.id === id), st = S.carState[id] || { fuel: c.tank, dmg: 0 }, sel = S.car === id;
        const pk = S.parked[id], here = pk && pk.g === g.id, waited = here ? S.stats.time - pk.t : 0, ready = here && waited >= PARK_FREE;
        let sub = "Paliwo " + Math.round(st.fuel) + "/" + c.tank + " L · uszkodzenia " + Math.round(st.dmg) + "%";
        if (pk && !here) sub += " · stoi w innym garażu";
        if (here) sub += ready ? " · serwis gotowy" : " · serwis za " + Math.ceil((PARK_FREE - waited) / 60 * 10) / 10 + " min";
        box.appendChild(shopItem(swatch(lookOf(id).color), c.name, sub,
            sel ? { text: "Jedziesz", cls: "is-on" } : { text: "Weź", cls: "is-owned" }, sel, sel, () => {
                S.parked[S.car] = { g: g.id, t: S.stats.time };   // bieżące auto zostaje tutaj
                S.car = id;
                if (ready) { S.carState[id] = { fuel: c.tank, dmg: 0 }; message("Darmowy serwis: pełny bak i naprawa", "good"); }
                else message("Jedziesz: " + c.name);
                delete S.parked[id];
                placePlayerMesh(); save(); renderShop(); renderGarageSheet(); renderOnce();
            }));
    });
    const cur = S.car, pk = S.parked[cur];
    if (!pk) {
        const hint = document.createElement("p"); hint.className = "sheet-hint";
        hint.textContent = "Wskazówka: weź inne auto, a to zostanie tutaj na serwis.";
        box.appendChild(hint);
    }
}
$("sheetClose").addEventListener("click", closeSheet);

// ---------- panel „Garaże” na stronie ----------
function garageIcon(own) { const s = document.createElement("span"); s.className = "swatch-car swatch-garage" + (own ? " is-own" : ""); return s; }
function renderGarages() {
    const box = $("garages"); if (!box) return;
    box.textContent = "";
    $("garagesInfo").textContent = "Miejsca na auta: " + S.cars.length + " / " + carSlots() + " (3 bazowo + 2 za każdy garaż). Garaże: " + S.garages.length + ".";
    garageSites.forEach((g) => {
        const own = S.garages.includes(g.id), d = Math.hypot(g.x - P.x, g.z - P.z);
        box.appendChild(shopItem(garageIcon(own), "Garaż · " + g.name, (own ? "Twój · " : "") + "kryjówka, serwis, 2 miejsca · " + (d / 1000).toFixed(1).replace(".", ",") + " km stąd",
            own ? { text: "Trasa", cls: "is-owned" } : { text: fmt(g.price) + " monet" }, false, !own && S.coins < g.price,
            () => { if (own) setWaypoint(g.x, g.z, "garaż · " + g.name); else buyGarage(g); }));
    });
}

// ---------- miejsce startu ----------
function startOptions() {
    const list = [];
    if (S.pos[S.map]) list.push({ id: "last", label: "Tam, gdzie skończyłeś" });
    list.push({ id: "station", label: "Przy stacji paliw" });
    garageSites.filter((g) => S.garages.includes(g.id)).forEach((g) => list.push({ id: g.id, label: "Garaż · " + g.name }));
    return list;
}
function renderStartSelect() {
    const opts = startOptions(), wrapEl = $("startPick"), sel = $("startSel");
    wrapEl.hidden = opts.length < 2;
    sel.textContent = "";
    opts.forEach((o) => sel.appendChild(Object.assign(document.createElement("option"), { value: o.id, textContent: o.label })));
    const pref = S.startAt[S.map];
    if (pref && opts.some((o) => o.id === pref)) sel.value = pref;
}
function applyStartChoice() {
    const sel = $("startSel");
    if ($("startPick").hidden || !sel.value) return;
    S.startAt[S.map] = sel.value;
    if (sel.value === "station") placeAtSite(stations[0]);
    else if (sel.value !== "last") { const g = garageSites.find((x) => x.id === sel.value); if (g) placeAtSite(g); }
    updateCamera(0, true);
}
