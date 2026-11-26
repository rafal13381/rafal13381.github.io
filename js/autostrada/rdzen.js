// Autostrada — rdzeń: dane, zapis postępu, pomocnicze, animacje i renderer.
// Gra to kilka zwykłych skryptów (nie modułów) dzielących globalny zasięg leksykalny — działa też z file://.
// Kolejność wczytywania: rdzen, drogi, auta, swiat, fizyka, ruch, zlecenia, drift, wyscigi, policja, garaze, warsztat, hud, ui, petla, cheaty.
const $ = (id) => document.getElementById(id);
const canvas = $("road"), wrap = $("roadWrap"), overlay = $("overlay");
const SAVE_KEY = "autostrada-postep";
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
window.AS = window.AS || {}; // tylko do testów i debugowania
const CHEAT = { god: false, fuel: false, ghost: false, speed: 1 }; // kody z konsoli (cheaty.js), tylko na tę sesję

// ---------- dane: auta ----------
// Fizyka: vmax km/h, accel m/s², brake m/s², steer — maks. skręt kół (rad), gripF/gripR — przyczepność osi, drive — napęd,
// wb — rozstaw osi. Kształt (shape): długość, szerokość, promień koła, prześwit, osie, linia okien, przód, tył, kabina, dach.
const CARS = [
    { id: "maluch", name: "Maluch", desc: "Skromny początek: mały bak, niewielka moc.", price: 0,
        vmax: 115, accel: 5.5, brake: 15, steer: 0.62, gripF: 1.0, gripR: 1.3, drive: "fwd", wb: 2.1, tank: 30, cons: 3.6, dur: 1.0, color: "#E5484D",
        shape: { L: 3.3, W: 1.56, WR: 0.3, ride: 0.17, axR: -1.05, axF: 1.05, belt: 0.84, nose: 0.56, hood: 0.78, tail: 0.74, deck: 0.8, roof: 1.4,
            cab: [-1.2, -0.85, 0.3, 0.72], round: 0.16, lights: "round", rim: 0 } },
    { id: "kombi", name: "Kombi Rodzinne", desc: "Większy bak i solidna karoseria.", price: 250,
        vmax: 150, accel: 6.5, brake: 16, steer: 0.6, gripF: 1.05, gripR: 1.35, drive: "fwd", wb: 2.75, tank: 50, cons: 3.8, dur: 1.4, color: "#3E63DD",
        shape: { L: 4.6, W: 1.8, WR: 0.33, ride: 0.19, axR: -1.45, axF: 1.32, belt: 0.92, nose: 0.66, hood: 0.86, tail: 0.88, deck: 0.92, roof: 1.5,
            cab: [-2.18, -2.08, 0.22, 0.98], round: 0.1, lights: "rect", rim: 1, wagon: true, rails: true } },
    { id: "terenowka", name: "Terenówka 4×4", desc: "Nie zwalnia poza drogą i pewnie trzyma się śniegu.", price: 500,
        vmax: 140, accel: 6.2, brake: 15, steer: 0.58, gripF: 1.35, gripR: 1.5, drive: "awd", wb: 2.75, tank: 70, cons: 5.0, dur: 2.0, offroad: true, color: "#30A46C",
        shape: { L: 4.4, W: 2.0, WR: 0.44, ride: 0.42, axR: -1.38, axF: 1.38, belt: 1.24, nose: 1.02, hood: 1.2, tail: 1.18, deck: 1.24, roof: 2.0,
            cab: [-2.05, -1.98, 0.42, 0.82], round: 0.05, lights: "round", rim: 2, box: true, spare: true, rack: true } },
    { id: "sport", name: "Sportowe Coupé", desc: "Szybkie i zwinne, ale dużo pali i łatwo się rysuje.", price: 900,
        vmax: 210, accel: 10, brake: 20, steer: 0.6, gripF: 1.2, gripR: 1.38, drive: "rwd", wb: 2.75, tank: 45, cons: 6.0, dur: 0.85, color: "#F5A524",
        shape: { L: 4.4, W: 1.92, WR: 0.35, ride: 0.13, axR: -1.32, axF: 1.43, belt: 0.8, nose: 0.42, hood: 0.72, tail: 0.8, deck: 0.82, roof: 1.2,
            cab: [-1.35, -0.72, 0.12, 0.92], round: 0.12, lights: "strip", rim: 1, wedge: true, ducktail: true } },
    { id: "elektryk", name: "Elektryk GT", desc: "Najszybszy i najoszczędniejszy. Ładuje się na stacjach.", price: 1500,
        vmax: 235, accel: 12, brake: 21, steer: 0.6, gripF: 1.28, gripR: 1.42, drive: "awd", wb: 3.0, tank: 60, cons: 2.6, dur: 1.3, color: "#E2E4E9",
        shape: { L: 4.8, W: 1.95, WR: 0.36, ride: 0.15, axR: -1.5, axF: 1.5, belt: 0.82, nose: 0.52, hood: 0.76, tail: 0.86, deck: 0.86, roof: 1.32,
            cab: [-2.0, -1.05, 0.22, 1.05], round: 0.14, lights: "strip", rim: 2, fastback: true, lightbar: true } },
    { id: "slizgacz", name: "Ślizgacz", desc: "Lekkie coupé z napędem na tył. Tani wstęp do driftu.", price: 650, drift: true,
        vmax: 175, accel: 8.4, brake: 18, steer: 0.82, gripF: 1.15, gripR: 0.86, drive: "rwd", wb: 2.45, tank: 45, cons: 4.8, dur: 1.1, color: "#F2F2F2",
        shape: { L: 4.3, W: 1.74, WR: 0.33, ride: 0.15, axR: -1.25, axF: 1.2, belt: 0.82, nose: 0.6, hood: 0.78, tail: 0.82, deck: 0.86, roof: 1.3,
            cab: [-1.4, -0.98, 0.28, 0.82], round: 0.05, lights: "popup", rim: 3, box: true } },
    { id: "kometa", name: "Kometa RWD", desc: "Szeroka karoseria, duże skrzydło i dużo mocy na tylne koła.", price: 1800, drift: true,
        vmax: 220, accel: 11.5, brake: 22, steer: 0.9, gripF: 1.32, gripR: 0.98, drive: "rwd", wb: 2.6, tank: 55, cons: 6.4, dur: 1.2, color: "#8E4EC6",
        shape: { L: 4.5, W: 2.02, WR: 0.36, ride: 0.11, axR: -1.32, axF: 1.32, belt: 0.76, nose: 0.42, hood: 0.7, tail: 0.8, deck: 0.82, roof: 1.17,
            cab: [-1.2, -0.72, 0.18, 0.88], round: 0.1, lights: "strip", rim: 3, wedge: true, flares: true, wing: true } }
];
const CIVIL = [ // modele ruchu ulicznego: prostsze, bez fazek
    { id: "hatch", shape: { L: 3.9, W: 1.72, WR: 0.31, ride: 0.17, axR: -1.2, axF: 1.25, belt: 0.88, nose: 0.62, hood: 0.82, tail: 0.86, deck: 0.92, roof: 1.48, cab: [-1.9, -1.75, 0.3, 0.9], lights: "rect", wagon: true } },
    { id: "sedan", shape: { L: 4.6, W: 1.8, WR: 0.33, ride: 0.17, axR: -1.4, axF: 1.4, belt: 0.88, nose: 0.62, hood: 0.84, tail: 0.86, deck: 0.92, roof: 1.45, cab: [-1.3, -0.8, 0.4, 1.0], lights: "rect" } },
    { id: "van", shape: { L: 5.0, W: 1.95, WR: 0.36, ride: 0.22, axR: -1.7, axF: 1.6, belt: 1.05, nose: 0.8, hood: 1.05, tail: 2.1, deck: 2.1, roof: 2.15, cab: [-2.45, -2.4, 1.5, 1.95], lights: "rect", box: true } },
    { id: "truck", shape: { L: 7.2, W: 2.3, WR: 0.48, ride: 0.35, axR: -2.6, axF: 2.4, belt: 1.5, nose: 1.4, hood: 1.5, tail: 2.9, deck: 2.9, roof: 3.0, cab: [2.0, 2.05, 2.85, 3.1], lights: "rect", box: true, truck: true } }
];
const POLICE = { id: "policja", shape: { L: 4.7, W: 1.86, WR: 0.34, ride: 0.17, axR: -1.42, axF: 1.42, belt: 0.88, nose: 0.6, hood: 0.82, tail: 0.86, deck: 0.92, roof: 1.45, cab: [-1.3, -0.8, 0.4, 1.0], lights: "rect", police: true } };

// ---------- dane: mapy ----------
// size — bok świata w metrach; layout — styl sieci dróg (drogi.js); districts — wagi dzielnic.
const MAPS = [
    { id: "las", name: "Leśne Mazury", desc: "Kręte drogi przez lasy i wioski, rzeka z mostami.", price: 0, size: 1150, seed: 11, kind: "forest", layout: "forest",
        districts: { otwarte: 3, wies: 2 }, river: true,
        ground: "#6FAE61", road: "#4A4E57", line: "#F2F2F2", sky: "#A7D3F2", fog: "#C9E2F2", fogNear: 90, fogFar: 520, sun: 1, friction: 1, traffic: 12 },
    { id: "miasto", name: "Miasto", desc: "Ukośna aleja, rondo w centrum, dzielnice i strefa przemysłowa.", price: 300, size: 1200, seed: 23, kind: "city", layout: "city",
        districts: { centrum: 3, przedmiescia: 2, przemysl: 1, park: 1 },
        ground: "#A3A9B0", road: "#3F434B", line: "#F5F5F5", sky: "#B9D4EA", fog: "#CCD9E4", fogNear: 110, fogFar: 600, sun: 1, friction: 1, traffic: 24 },
    { id: "pustynia", name: "Pustynia o zachodzie", desc: "Długa droga szybkiego ruchu i rzadkie odgałęzienia. Piasek spowalnia.", price: 500, size: 1300, seed: 37, kind: "desert", layout: "desert",
        districts: { otwarte: 4, przemysl: 1, wies: 1 },
        ground: "#E2C089", road: "#5B5148", line: "#FFF1D6", sky: "#F6B98A", fog: "#F3C9A0", fogNear: 80, fogFar: 560, sun: 0.95, friction: 0.9, traffic: 10 },
    { id: "zima", name: "Zima w górach", desc: "Serpentyna z nawrotami i śliska nawierzchnia.", price: 700, size: 1150, seed: 51, kind: "winter", layout: "winter",
        districts: { otwarte: 3, wies: 2 },
        ground: "#EEF3F7", road: "#5E636C", line: "#FFFFFF", sky: "#C7D6E4", fog: "#DCE6EF", fogNear: 50, fogFar: 380, sun: 0.8, friction: 0.55, traffic: 9 },
    { id: "neon", name: "Neonowe miasto nocą", desc: "Gęste centrum, obwodnica i kanał z mostami.", price: 1000, size: 1200, seed: 71, kind: "neon", layout: "neon", night: true,
        districts: { centrum: 4, przemysl: 1 }, river: true,
        ground: "#1B1D26", road: "#24262E", line: "#B8C2FF", sky: "#0B0B1A", fog: "#14112A", fogNear: 70, fogFar: 520, sun: 0.3, friction: 1, traffic: 20 }
];
const PLACES = ["Piekarnia", "Poczta", "Apteka", "Kwiaciarnia", "Warsztat", "Szkoła", "Biblioteka", "Pizzeria", "Przychodnia",
    "Ratusz", "Sklep rowerowy", "Kawiarnia", "Kino", "Hotel", "Ogrodnictwo", "Sklep zoologiczny", "Pralnia", "Księgarnia"];
const SHADY_PLACES = ["Stara hala", "Parking za myjnią", "Złomowisko", "Pusty magazyn", "Garaż bez numeru", "Molo", "Tylne wejście klubu"];
const PALETTE = ["#E5484D", "#F5A524", "#3E63DD", "#30A46C", "#8E4EC6", "#E2E4E9", "#4B5563", "#12A594", "#D6409F", "#1F2937"];
const PAINTS = ["#E5484D", "#B42318", "#F5A524", "#FFD60A", "#30A46C", "#0B6E4F", "#12A594", "#3E63DD", "#1E3A8A", "#8E4EC6",
    "#D6409F", "#F2F2F2", "#B8BCC4", "#4B5563", "#1F2937", "#0A0A0C"];
const FINISHES = { gloss: { name: "Połysk", clearcoat: 1, metalness: 0.1, roughness: 0.3 }, metal: { name: "Metalik", clearcoat: 1, metalness: 0.8, roughness: 0.35 }, matte: { name: "Mat", clearcoat: 0, metalness: 0.2, roughness: 0.85 } };

// ---------- dane: tuning ----------
// mods: mnożniki parametrów (+0.1 = +10%). Ceny bazowe mnożone przez klasę auta (carClass).
const PARTS = [
    { id: "engine", name: "Silnik", kind: "perf", prices: [120, 260, 480], levels: ["Ulepszona głowica", "Wałek i kolektor", "Silnik wyczynowy"],
        mods: [{ accel: 0.10, vmax: 0.05 }, { accel: 0.2, vmax: 0.1 }, { accel: 0.32, vmax: 0.16 }] },
    { id: "turbo", name: "Turbo", kind: "perf", prices: [150, 320, 560], levels: ["Małe turbo", "Turbo z intercoolerem", "Duże turbo"],
        mods: [{ accel: 0.08, vmax: 0.06, cons: 0.05 }, { accel: 0.16, vmax: 0.12, cons: 0.1 }, { accel: 0.26, vmax: 0.18, cons: 0.15 }] },
    { id: "gearbox", name: "Skrzynia biegów", kind: "perf", prices: [100, 220, 380], levels: ["Krótsze przełożenia", "Sprzęgło sportowe", "Skrzynia sekwencyjna"],
        mods: [{ accel: 0.06 }, { accel: 0.12 }, { accel: 0.18, vmax: 0.02 }] },
    { id: "suspension", name: "Zawieszenie", kind: "perf", prices: [90, 200, 360], levels: ["Twardsze sprężyny", "Gwint", "Zawieszenie wyczynowe"],
        mods: [{ handling: 0.06, gripF: 0.03, gripR: 0.03 }, { handling: 0.12, gripF: 0.06, gripR: 0.06 }, { handling: 0.18, gripF: 0.1, gripR: 0.1 }] },
    { id: "tyres", name: "Opony", kind: "perf", prices: [80, 180, 200], levels: ["Sportowe", "Wyczynowe", "Driftowe — luźny tył"],
        mods: [{ gripF: 0.08, gripR: 0.08 }, { gripF: 0.15, gripR: 0.15 }, { gripF: 0.05, gripR: -0.25, steer: 0.15 }] },
    { id: "brakes", name: "Hamulce", kind: "perf", prices: [70, 160, 300], levels: ["Klocki sportowe", "Większe tarcze", "Hamulce wyczynowe"],
        mods: [{ brake: 0.12 }, { brake: 0.24 }, { brake: 0.36 }] },
    { id: "armor", name: "Wzmocnienie", kind: "perf", prices: [80, 180, 320], levels: ["Wzmocnione progi", "Klatka", "Pancerne nadwozie"],
        mods: [{ dur: 0.15 }, { dur: 0.3 }, { dur: 0.5, accel: -0.03 }] },
    { id: "spoiler", name: "Spojler", kind: "look", prices: [60, 120, 200], levels: ["Lotka", "Skrzydło", "Skrzydło GT"],
        mods: [{ gripR: 0.01 }, { gripR: 0.03 }, { gripR: 0.05 }] },
    { id: "rims", name: "Felgi", kind: "look", prices: [60, 110, 180], levels: ["Pięcioramienne", "Siateczka", "Głęboki rant"],
        mods: [{}, {}, {}] },
    { id: "low", name: "Obniżenie", kind: "look", prices: [50, 100, 160], levels: ["−2 cm", "−4 cm", "−6 cm"],
        mods: [{ handling: 0.02 }, { handling: 0.04 }, { handling: 0.06 }] },
    { id: "neon", name: "Neon pod autem", kind: "look", prices: [70, 70, 70], levels: ["Niebieski", "Różowy", "Zielony"],
        mods: [{}, {}, {}] }
];
const NEON_COLORS = ["#3EA6FF", "#FF4FD8", "#3DFF8B"];
const PAINT_PRICE = 120;
const carClass = (car) => 0.6 + car.price / 1000;
const partPrice = (car, part, lvl) => Math.round(part.prices[lvl - 1] * carClass(car) / 5) * 5;

const FUEL_PRICE = 1;     // moneta za litr
const REPAIR_PRICE = 0.5; // moneta za 1% uszkodzeń
const LANE = 3.4;         // odsunięcie pasa ruchu od osi zwykłej jezdni
const KMH = 3.6;

// ---------- pomocnicze ----------
function rng(seed) { // mulberry32 — ten sam świat przy każdym wejściu
    return function () {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}
const fmt = (n) => Math.round(n).toLocaleString("pl-PL");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const dist2 = (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);
const coinsWord = (n) => (n === 1 ? "moneta" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "monety" : "monet");
const fmtTime = (s) => Math.floor(s / 60) + ":" + (s % 60).toFixed(1).padStart(4, "0").replace(".", ",");

// ---------- zapis postępu (v3) ----------
function defaultSave() {
    return { v: 3, coins: 50, km: 0, jobs: 0, car: "maluch", map: "las",
        cars: ["maluch"], maps: ["las"], carState: { maluch: { fuel: 30, dmg: 0 } }, pos: {},
        tune: {}, look: {}, garages: [], parked: {}, records: {}, drift: {}, heat: 0,
        stats: { time: 0, races: 0, wins: 0, busted: 0, driftBest: 0 }, startAt: {}, notice: "" };
}
function migrate(raw) {
    const S = Object.assign(defaultSave(), raw || {});
    if (raw && raw.v !== 3) { // v2 → v3: mapy zostały przebudowane, stare pozycje nie pasują do nowych dróg
        try { localStorage.setItem(SAVE_KEY + "-v2-kopia", JSON.stringify(raw)); } catch (e) {}
        S.v = 3; S.pos = {}; S.notice = "maps";
    }
    // przycinanie i porządkowanie
    S.cars = S.cars.filter((id) => CARS.some((c) => c.id === id));
    if (!S.cars.includes("maluch")) S.cars.unshift("maluch");
    S.maps = S.maps.filter((id) => MAPS.some((m) => m.id === id));
    if (!S.maps.includes("las")) S.maps.unshift("las");
    if (!S.cars.includes(S.car)) S.car = "maluch";
    if (!S.maps.includes(S.map)) S.map = "las";
    S.coins = Math.max(0, Math.floor(+S.coins || 0));
    S.heat = clamp(+S.heat || 0, 0, 5.99);
    S.stats = Object.assign(defaultSave().stats, S.stats || {});
    Object.keys(S.tune).forEach((cid) => PARTS.forEach((p) => {
        const t = S.tune[cid]; if (t[p.id] != null) t[p.id] = clamp(Math.round(t[p.id]), 0, 3);
    }));
    S.cars.forEach((id) => {
        const car = CARS.find((c) => c.id === id);
        if (!S.carState[id]) S.carState[id] = { fuel: car.tank, dmg: 0 };
        if (!S.look[id]) S.look[id] = { color: car.color, finish: id === "elektryk" || id === "kometa" ? "metal" : "gloss", accent: "" };
        if (!S.tune[id]) S.tune[id] = {};
    });
    return S;
}
let S;
try { S = migrate(JSON.parse(localStorage.getItem(SAVE_KEY))); } catch (e) { S = migrate(null); }
try { localStorage.removeItem("autostrada-rekord"); } catch (e) {} // klucz bardzo starej wersji gry
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }
const carSpec = () => CARS.find((c) => c.id === S.car);
const mapSpec = () => MAPS.find((m) => m.id === S.map);
function cs() { // stan wybranego auta: paliwo i uszkodzenia
    if (!S.carState[S.car]) S.carState[S.car] = { fuel: carSpec().tank, dmg: 0 };
    return S.carState[S.car];
}
function tuneOf(id) { return S.tune[id] || (S.tune[id] = {}); }
function lookOf(id) {
    const car = CARS.find((c) => c.id === id);
    return S.look[id] || (S.look[id] = { color: car.color, finish: "gloss", accent: "" });
}
// parametry auta po tuningu: z tego czytają fizyka, HUD i warsztat
function effSpec(id, tuneOverride) {
    const base = CARS.find((c) => c.id === (id || S.car));
    const t = tuneOverride || tuneOf(base.id), m = { vmax: 0, accel: 0, handling: 0, gripF: 0, gripR: 0, brake: 0, dur: 0, cons: 0, steer: 0 };
    PARTS.forEach((p) => { const l = t[p.id] || 0; if (l) Object.entries(p.mods[l - 1]).forEach(([k, v]) => { m[k] += v; }); });
    return Object.assign({}, base, {
        vmax: base.vmax * (1 + m.vmax), accel: base.accel * (1 + m.accel), brake: base.brake * (1 + m.brake),
        gripF: base.gripF * (1 + m.gripF), gripR: base.gripR * (1 + m.gripR), dur: base.dur * (1 + m.dur),
        cons: base.cons * (1 + m.cons), steer: base.steer * (1 + m.steer), handling: 1 + m.handling
    });
}
const carSlots = () => 3 + 2 * S.garages.length;

// ---------- animacje: tweeny i sprężyny ----------
// Każda animacja zwraca Promise. Przy prefers-reduced-motion czas = 0 (zmiana od razu). Anim.finishAll() pomija bieżące.
const EASE = {
    linear: (t) => t,
    inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    out: (t) => 1 - Math.pow(1 - t, 3),
    outBack: (t) => { const c = 1.70158, c3 = c + 1; return 1 + c3 * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
};
const Anim = {
    list: [],
    tween(o) { // {dur, ease, onUpdate(k), onDone}
        return new Promise((resolve) => {
            const a = { kind: "tween", t: 0, dur: reduceMotion.matches ? 0 : (o.dur || 0.5), ease: EASE[o.ease || "inOut"], o, resolve };
            if (a.dur <= 0) { o.onUpdate && o.onUpdate(1); o.onDone && o.onDone(); resolve(); return; }
            this.list.push(a);
        });
    },
    spring(o) { // sprężyna tłumiona: {from, to, zeta, omega, onUpdate(v)}; zeta = 1 krytyczna, < 1 z ugięciem
        return new Promise((resolve) => {
            const a = { kind: "spring", x: o.from, v: o.v || 0, o, resolve };
            if (reduceMotion.matches) { o.onUpdate(o.to); resolve(); return; }
            this.list.push(a);
        });
    },
    wait(s) { return this.tween({ dur: s, onUpdate() {} }); },
    update(dt) {
        if (!this.list.length) return;
        this.list = this.list.filter((a) => {
            if (a.kind === "tween") {
                a.t = Math.min(1, a.t + dt / a.dur);
                a.o.onUpdate && a.o.onUpdate(a.ease(a.t));
                if (a.t >= 1) { a.o.onDone && a.o.onDone(); a.resolve(); return false; }
                return true;
            }
            const { to, zeta = 0.45, omega = 14 } = a.o, steps = Math.max(1, Math.ceil(dt / 0.004)), h = dt / steps;
            for (let i = 0; i < steps; i++) { const acc = -2 * zeta * omega * a.v - omega * omega * (a.x - to); a.v += acc * h; a.x += a.v * h; }
            a.o.onUpdate(a.x);
            if (Math.abs(a.x - to) < 0.0005 && Math.abs(a.v) < 0.005) { a.o.onUpdate(to); a.resolve(); return false; }
            return true;
        });
    },
    finishAll() {
        const l = this.list; this.list = [];
        l.forEach((a) => {
            if (a.kind === "tween") { a.o.onUpdate && a.o.onUpdate(1); a.o.onDone && a.o.onDone(); } else a.o.onUpdate(a.o.to);
            a.resolve();
        });
    },
    get busy() { return this.list.length > 0; }
};

// ---------- renderer ----------
let renderer;
try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
} catch (e) {
    $("ovTitle").textContent = "Brak WebGL";
    $("ovText").textContent = "Ta przeglądarka lub urządzenie nie obsługuje grafiki 3D (WebGL), więc gra nie może się uruchomić.";
    $("startBtn").hidden = true;
    throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 900);
const hemi = new THREE.HemisphereLight(0xffffff, 0x445544, 1.2);
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 220 });
sun.shadow.bias = -0.0006;
scene.add(hemi, sun, sun.target);

// wspólne obiekty pomocnicze (bez alokacji w pętli)
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// stan bieżącej mapy (wypełnia swiat.js)
let world = null;          // grupa obiektów mapy, usuwana przy zmianie
let WORLD = 1200;          // bok świata
let stations = [], workshops = [], garageSites = [], races = [], zones = [], coins = [], cans = [];
let traffic = [], snow = null, coinMesh = null, canMesh = null, envMap = null;
let state = "ready";       // ready | run | pause | workshop
let gameTime = 0;          // sekundy jazdy w tej sesji (S.stats.time — łącznie)
