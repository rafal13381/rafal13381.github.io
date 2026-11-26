// Autostrada — kody do wpisania w konsoli przeglądarki (F12 → Konsola). Lista: cheat.pomoc()
// Przełączniki (nieśmiertelność, paliwo, duch, turbo) działają tylko do przeładowania strony; monety, auta i tuning się zapisują.

(function () {
    const onOff = (v, cur) => (v === undefined ? !cur : !!v);
    const say = (text) => { message("Kod: " + text, "good"); return text; };
    const commit = () => { save(); renderShop(); if (state !== "run") renderOnce(); };
    const carIds = () => CARS.map((c) => c.id).join(", ");
    const blockedHere = () => (state === "workshop" || state === "menu" ? "Najpierw wyjdź z warsztatu albo garażu." : raceActive() ? "Najpierw skończ albo przerwij wyścig (R)." : "");

    const cheat = {
        pomoc() {
            console.log("%cAutostrada — kody", "font-weight:bold;font-size:14px");
            console.table({
                "cheat.kasa(n)": "dodaje n monet (domyślnie 10 000)",
                "cheat.auto(id)": "daje auto i od razu do niego wsiadasz · id: " + carIds(),
                "cheat.wszystko()": "wszystkie auta, mapy i garaże na tej mapie",
                "cheat.tuning()": "wszystkie części na poziom 3 w bieżącym aucie",
                "cheat.naprawa()": "pełny bak, zero uszkodzeń, całe opony",
                "cheat.niesmiertelnosc()": "przełącza: auto się nie psuje",
                "cheat.paliwo()": "przełącza: paliwo się nie kończy",
                "cheat.duch()": "przełącza: policja cię ignoruje",
                "cheat.gwiazdki(n)": "ustawia poziom poszukiwania 0–5",
                "cheat.turbo(x)": "mnożnik prędkości i przyspieszenia (1 = normalnie, max 3)",
                "cheat.teleport(gdzie)": "\"stacja\", \"warsztat\" albo \"garaz\"",
            });
            return "Przełączniki bez argumentu włączają/wyłączają, np. cheat.duch() albo cheat.duch(false).";
        },
        kasa(n = 10000) {
            n = Math.floor(+n || 0);
            S.coins = Math.max(0, S.coins + n); commit();
            return say((n >= 0 ? "+" : "") + fmt(n) + " monet (masz " + fmt(S.coins) + ")");
        },
        auto(id) {
            const c = CARS.find((x) => x.id === id);
            if (!c) return "Nie ma takiego auta. Dostępne: " + carIds();
            const why = blockedHere(); if (why) return why;
            if (!S.cars.includes(id)) { S.cars.push(id); S.carState[id] = { fuel: c.tank, dmg: 0 }; lookOf(id); tuneOf(id); }
            delete S.parked[id];
            S.car = id; placePlayerMesh(); commit();
            return say("jedziesz: " + c.name);
        },
        wszystko() {
            CARS.forEach((c) => { if (!S.cars.includes(c.id)) { S.cars.push(c.id); S.carState[c.id] = { fuel: c.tank, dmg: 0 }; lookOf(c.id); tuneOf(c.id); } });
            MAPS.forEach((m) => { if (!S.maps.includes(m.id)) S.maps.push(m.id); });
            garageSites.forEach((g) => { if (!S.garages.includes(g.id)) { S.garages.push(g.id); paintGarage(g); } });
            commit(); renderStartSelect();
            return say("wszystkie auta, mapy i garaże na tej mapie");
        },
        tuning() {
            if (state === "workshop") return "Wyjdź z warsztatu, żeby zobaczyć zmiany.";
            const t = tuneOf(S.car);
            PARTS.forEach((p) => { t[p.id] = 3; });
            placePlayerMesh(); commit();
            return say("pełny tuning: " + carSpec().name);
        },
        naprawa() {
            S.carState[S.car] = { fuel: carSpec().tank, dmg: 0 }; P.flat = 0; lastEmpty = false; commit();
            return say("auto naprawione i zatankowane");
        },
        niesmiertelnosc(v) { CHEAT.god = onOff(v, CHEAT.god); return say("nieśmiertelność " + (CHEAT.god ? "włączona" : "wyłączona")); },
        paliwo(v) { CHEAT.fuel = onOff(v, CHEAT.fuel); return say("nieskończone paliwo " + (CHEAT.fuel ? "włączone" : "wyłączone")); },
        duch(v) {
            CHEAT.ghost = onOff(v, CHEAT.ghost);
            if (CHEAT.ghost && stars() > 0) policeClear();
            return say("policja cię " + (CHEAT.ghost ? "ignoruje" : "znów widzi"));
        },
        gwiazdki(n = 0) {
            n = clamp(Math.floor(+n || 0), 0, 5);
            if (n === 0) policeClear(); else { CHEAT.ghost = false; S.heat = n + 0.01; POL.unseen = 0; POL.escapeT = 0; POL.spawnT = 0; }
            save();
            return say("poziom poszukiwania: " + "★".repeat(n) + "☆".repeat(5 - n));
        },
        turbo(x = 2) {
            CHEAT.speed = clamp(+x || 1, 0.5, 3); refreshCar();
            return say("turbo ×" + CHEAT.speed);
        },
        teleport(where = "stacja") {
            const why = blockedHere(); if (why) return why;
            const w = String(where).toLowerCase().replace("ż", "z");
            const own = garageSites.filter((g) => S.garages.includes(g.id));
            const site = w === "stacja" ? stations[0] : w === "warsztat" ? workshops[0] : w === "garaz" ? (own[0] || garageSites[0]) : null;
            if (!site) return "Nie znam takiego miejsca. Wpisz \"stacja\", \"warsztat\" albo \"garaz\".";
            placeAtSite(site); updateCamera(0, true); if (state !== "run") renderOnce();
            return say("teleport: " + w);
        },
    };
    cheat.help = cheat.pomoc;
    window.cheat = cheat;
    AS.cheat = cheat;
    console.log("%cAutostrada%c Masz konsolę? Wpisz cheat.pomoc()", "background:#E5484D;color:#fff;padding:2px 6px;border-radius:4px;font-weight:bold", "color:inherit;padding-left:6px");
})();
