// Pasjans (Klondike): przeciąganie 1:1, dotknięcie = najlepszy ruch, cofanie, podpowiedź, statystyki i zapis.
(function () {
    "use strict";

    var KEY_STATE = "pasjans-stan";
    var KEY_STATS = "pasjans-statystyki";

    var SUITS = [
        { name: "pik", red: false },
        { name: "kier", red: true },
        { name: "karo", red: true },
        { name: "trefl", red: false }
    ];
    var RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
    var RANK_NAMES = ["As", "Dwójka", "Trójka", "Czwórka", "Piątka", "Szóstka", "Siódemka", "Ósemka",
        "Dziewiątka", "Dziesiątka", "Walet", "Dama", "Król"];
    // czerwone kolory są obrysem, czarne wypełnieniem: talia zostaje czarno-biała
    var SUIT_SVG = [
        '<path d="M12 2.5c-2.6 3.6-8 6.6-8 11a4.3 4.3 0 0 0 7.2 3.1L10 21.5h4l-1.2-4.9A4.3 4.3 0 0 0 20 13.5c0-4.4-5.4-7.4-8-11z"/>',
        '<path d="M12 20.5S3 15.2 3 9.2A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 9 2.2c0 6-9 11.3-9 11.3z"/>',
        '<path d="M12 2.5 19.5 12 12 21.5 4.5 12z"/>',
        '<circle cx="12" cy="7.2" r="4.1"/><circle cx="7.3" cy="13.4" r="4.1"/><circle cx="16.7" cy="13.4" r="4.1"/><circle cx="12" cy="12.4" r="2.6"/><path d="M12 12 9.8 21.5h4.4z"/>'
    ];

    function suit(id) { return Math.floor(id / 13); }
    function rank(id) { return id % 13 + 1; }
    function isRed(id) { return SUITS[suit(id)].red; }
    function cardName(id) { return RANK_NAMES[rank(id) - 1] + " " + SUITS[suit(id)].name; }
    function suitSvg(s, cls) {
        return '<svg class="pjs-suit ' + (SUITS[s].red ? "is-red " : "") + cls + '" viewBox="0 0 24 24" aria-hidden="true">' + SUIT_SVG[s] + "</svg>";
    }

    // ---------- elementy ----------
    var board = document.getElementById("pjsBoard");
    var timeEl = document.getElementById("pjsTime");
    var movesEl = document.getElementById("pjsMoves");
    var undoBtn = document.getElementById("pjsUndo");
    var hintBtn = document.getElementById("pjsHint");
    var newBtn = document.getElementById("pjsNew");
    var finishBtn = document.getElementById("pjsFinish");
    var winEl = document.getElementById("pjsWin");
    var winTextEl = document.getElementById("pjsWinText");
    var toastEl = document.getElementById("toast");
    var modeBtns = Array.prototype.slice.call(document.querySelectorAll("[data-draw]"));

    function store(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* brak pamięci */ } }
    function load(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }

    var toastTimer = null;
    function toast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 2200);
    }
    function fmt(sec) {
        sec = Math.floor(sec);
        var h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60;
        return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0");
    }
    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // ---------- stan ----------
    // G = { mode, stock, waste, found[4], tab[7], up[52], moves, time, done, counted }
    var G = null;
    var history = [];
    var L = null;          // bieżący układ: wymiary i pozycje
    var loc = [];          // loc[id] = { p: "stock"|"waste"|"found"|"tab", i, k }
    var cardEls = [];
    var slotEls = {};

    function pileArr(p, i) {
        if (p === "stock") return G.stock;
        if (p === "waste") return G.waste;
        if (p === "found") return G.found[i];
        return G.tab[i];
    }

    function shuffle(a) {
        for (var k = a.length - 1; k > 0; k--) {
            var r = Math.floor(Math.random() * (k + 1));
            var t = a[k]; a[k] = a[r]; a[r] = t;
        }
        return a;
    }

    // ---------- statystyki ----------
    function loadStats() {
        var st = load(KEY_STATS) || {};
        ["1", "3"].forEach(function (m) {
            var p = st[m] || {};
            st[m] = { gry: p.gry | 0, wygrane: p.wygrane | 0, czas: p.czas | 0, najCzas: p.najCzas | 0, najRuchy: p.najRuchy | 0 };
        });
        st.seria = st.seria | 0;
        st.najSeria = st.najSeria | 0;
        return st;
    }
    function countGame() {
        if (G.counted) return;
        G.counted = true;
        var st = loadStats();
        st[G.mode].gry++;
        store(KEY_STATS, st);
    }
    function renderStats() {
        var st = loadStats(), gry = 0, wygrane = 0;
        var rows = ["1", "3"].map(function (m) {
            var p = st[m];
            gry += p.gry; wygrane += p.wygrane;
            return "<tr" + (G && G.mode === m ? ' class="is-current"' : "") + '><th scope="row">Po ' + m + "</th><td>" + p.gry + "</td><td>" + p.wygrane +
                "</td><td>" + (p.najCzas ? fmt(p.najCzas) : "—") + "</td><td>" + (p.wygrane ? fmt(p.czas / p.wygrane) : "—") +
                "</td><td>" + (p.najRuchy || "—") + "</td></tr>";
        });
        document.getElementById("pjsStatRows").innerHTML = rows.join("");
        document.getElementById("pjsStatWon").textContent = wygrane;
        document.getElementById("pjsStatWonOf").textContent = "z " + gry + " rozpoczętych";
        document.getElementById("pjsStatRate").textContent = gry ? Math.round(wygrane / gry * 100) + "%" : "—";
        document.getElementById("pjsStatStreak").textContent = st.seria;
        document.getElementById("pjsStatStreakBest").textContent = "najdłuższa " + st.najSeria;
        var cur = st[G ? G.mode : "1"];
        document.getElementById("pjsStatBest").textContent = cur.najCzas ? fmt(cur.najCzas) : "—";
        document.getElementById("pjsStatBestNote").textContent = "dobieranie po " + (G ? G.mode : "1");
    }

    // ---------- karty w DOM ----------
    function buildCards() {
        var slots = ["stock", "waste", "found0", "found1", "found2", "found3", "tab0", "tab1", "tab2", "tab3", "tab4", "tab5", "tab6"];
        slots.forEach(function (name) {
            var el = document.createElement("div");
            el.className = "pjs-slot";
            el.dataset.slot = name;
            if (name === "stock") {
                el.setAttribute("role", "button");
                el.tabIndex = 0;
                el.setAttribute("aria-label", "Talia");
                el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/></svg>';
            } else if (name.indexOf("found") === 0) {
                el.innerHTML = "<span>A</span>";
            }
            board.appendChild(el);
            slotEls[name] = el;
        });
        for (var id = 0; id < 52; id++) {
            var r = rank(id), s = suit(id);
            var el = document.createElement("div");
            el.className = "pjs-card" + (r > 10 ? " is-face" : "");
            el.dataset.id = id;
            var pip = r > 10 ? '<span class="pjs-letter">' + RANKS[r - 1] + "</span>" + suitSvg(s, "pjs-pip-sm") : suitSvg(s, "pjs-pip");
            el.innerHTML = '<div class="pjs-inner"><div class="pjs-face pjs-front"><span class="pjs-corner"><b>' + RANKS[r - 1] + "</b>" +
                suitSvg(s, "pjs-corner-suit") + '</span><span class="pjs-center">' + pip + '</span></div><div class="pjs-face pjs-back"></div></div>';
            board.appendChild(el);
            cardEls.push(el);
        }
    }

    // ---------- układ ----------
    function layout() {
        var W = board.clientWidth;
        var gap = Math.max(4, Math.min(16, W * 0.018));
        var cw = (W - 6 * gap) / 7, ch = cw * 1.4;
        var col = function (i) { return i * (cw + gap); };
        var tabTop = ch + Math.max(gap * 1.6, 12);
        var downOff = ch * 0.1, upOffBase = ch * 0.27, upOffMin = ch * 0.19;
        var maxTab = Math.max(ch * 3.5, window.innerHeight * 0.92 - tabTop - 150);
        var pos = [];
        G.stock.forEach(function (id, k) { pos[id] = { x: 0, y: 0, z: 10 + k }; });
        // przy dobieraniu po 3 widać wachlarz trzech ostatnich kart
        var fanFrom = Math.max(0, G.waste.length - 3);
        G.waste.forEach(function (id, k) {
            var fan = G.mode === "3" ? Math.max(0, k - fanFrom) : 0;
            pos[id] = { x: col(1) + fan * cw * 0.28, y: 0, z: 10 + k };
        });
        G.found.forEach(function (f, i) { f.forEach(function (id, k) { pos[id] = { x: col(3 + i), y: 0, z: 10 + k }; }); });
        var bottom = tabTop + ch;
        G.tab.forEach(function (c, i) {
            var downs = 0, ups = 0;
            c.forEach(function (id, k) { if (k < c.length - 1) { if (G.up[id]) ups++; else downs++; } });
            var upOff = upOffBase;
            if (ups && downs * downOff + ups * upOff + ch > maxTab) {
                upOff = Math.max(upOffMin, (maxTab - ch - downs * downOff) / ups);
            }
            var y = tabTop;
            c.forEach(function (id, k) {
                pos[id] = { x: col(i), y: y, z: 10 + k };
                y += G.up[id] ? upOff : downOff;
            });
            if (c.length) bottom = Math.max(bottom, pos[c[c.length - 1]].y + ch);
        });
        L = { cw: cw, ch: ch, gap: gap, tabTop: tabTop, col: col, pos: pos, height: bottom, width: W };
    }

    function indexLoc() {
        loc = [];
        G.stock.forEach(function (id, k) { loc[id] = { p: "stock", i: 0, k: k }; });
        G.waste.forEach(function (id, k) { loc[id] = { p: "waste", i: 0, k: k }; });
        G.found.forEach(function (f, i) { f.forEach(function (id, k) { loc[id] = { p: "found", i: i, k: k }; }); });
        G.tab.forEach(function (c, i) { c.forEach(function (id, k) { loc[id] = { p: "tab", i: i, k: k }; }); });
    }

    function isMovable(id) {
        var l = loc[id];
        if (!G.up[id] || G.done) return false;
        if (l.p === "tab") return true;
        if (l.p === "waste") return l.k === G.waste.length - 1;
        if (l.p === "found") return l.k === G.found[l.i].length - 1;
        return false;
    }

    function render() {
        layout();
        indexLoc();
        board.style.setProperty("--cw", L.cw + "px");
        board.style.setProperty("--ch", L.ch + "px");
        board.style.height = L.height + "px";
        var slotPos = { stock: [0, 0], waste: [L.col(1), 0] };
        for (var i = 0; i < 4; i++) slotPos["found" + i] = [L.col(3 + i), 0];
        for (i = 0; i < 7; i++) slotPos["tab" + i] = [L.col(i), L.tabTop];
        Object.keys(slotPos).forEach(function (n) {
            slotEls[n].style.transform = "translate(" + slotPos[n][0] + "px," + slotPos[n][1] + "px)";
        });
        slotEls.stock.classList.toggle("is-empty", !G.waste.length);
        for (var id = 0; id < 52; id++) {
            var el = cardEls[id], p = L.pos[id];
            el.classList.toggle("up", !!G.up[id]);
            if (drag && drag.ids.indexOf(id) >= 0) continue;
            var moved = el._x !== undefined && (Math.abs(el._x - p.x) > 0.5 || Math.abs(el._y - p.y) > 0.5);
            el.style.transform = "translate(" + p.x + "px," + p.y + "px)";
            // karta w locie leci nad innymi, potem wraca na swoją warstwę
            el.style.zIndex = moved ? 400 + p.z : p.z;
            if (moved) {
                clearTimeout(el._zt);
                el._zt = setTimeout(function (e, z) { e.style.zIndex = z; }.bind(null, el, p.z), 380);
            }
            el._x = p.x; el._y = p.y;
            var l = loc[id];
            var focusable = isMovable(id) || (l.p === "stock" && l.k === G.stock.length - 1);
            el.tabIndex = focusable ? 0 : -1;
            el.setAttribute("role", focusable ? "button" : "img");
            el.setAttribute("aria-label", G.up[id] ? cardName(id) : (l.p === "stock" ? "Talia, dobierz" : "Karta zakryta"));
        }
        timeEl.textContent = fmt(G.time);
        movesEl.textContent = G.moves;
        undoBtn.disabled = !history.length || G.done;
        hintBtn.disabled = G.done;
        finishBtn.hidden = !canAutoFinish() || G.done;
        winEl.hidden = !G.done;
        modeBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.draw === G.mode ? "true" : "false"); });
        renderStats();
    }

    // ---------- reguły ----------
    function canTab(id, i) {
        var c = G.tab[i];
        if (!c.length) return rank(id) === 13;
        var top = c[c.length - 1];
        return G.up[top] && isRed(top) !== isRed(id) && rank(top) === rank(id) + 1;
    }
    function canFound(id, i) {
        var f = G.found[i];
        if (!f.length) return rank(id) === 1;
        var top = f[f.length - 1];
        return suit(top) === suit(id) && rank(id) === rank(top) + 1;
    }
    function foundFor(id) {
        for (var i = 0; i < 4; i++) if (G.found[i].length && canFound(id, i)) return i;
        for (i = 0; i < 4; i++) if (!G.found[i].length && canFound(id, i)) return i;
        return -1;
    }
    function runFrom(l) {
        var a = pileArr(l.p, l.i);
        return l.p === "tab" ? a.slice(l.k) : [a[a.length - 1]];
    }

    // ---------- ruchy ----------
    function snapshot() {
        history.push(JSON.stringify({ stock: G.stock, waste: G.waste, found: G.found, tab: G.tab, up: G.up, moves: G.moves }));
        if (history.length > 400) history.shift();
    }

    function startPlay() {
        countGame();
        if (!timerId && !G.done) startTimer();
    }

    function doMove(l, target) {
        var src = pileArr(l.p, l.i), dst = pileArr(target.p, target.i);
        snapshot();
        var cards = src.splice(l.k);
        Array.prototype.push.apply(dst, cards);
        if (l.p === "tab" && src.length && !G.up[src[src.length - 1]]) G.up[src[src.length - 1]] = true;
        G.moves++;
        startPlay();
        afterMove();
    }

    function draw() {
        if (G.done) return;
        if (G.stock.length) {
            snapshot();
            var n = Math.min(+G.mode, G.stock.length);
            for (var k = 0; k < n; k++) {
                var id = G.stock.pop();
                G.up[id] = true;
                G.waste.push(id);
            }
        } else if (G.waste.length) {
            snapshot();
            G.stock = G.waste.reverse();
            G.waste = [];
            G.stock.forEach(function (id) { G.up[id] = false; });
        } else return;
        G.moves++;
        startPlay();
        afterMove();
    }

    function nope(id) {
        var el = cardEls[id];
        el.classList.remove("nope");
        void el.offsetWidth;
        el.classList.add("nope");
    }

    // dotknięcie karty: fundament, potem kolumna z kartami, potem pusta kolumna
    function autoMove(id) {
        var l = loc[id];
        var run = runFrom(l);
        if (run.length === 1 && l.p !== "found") {
            var f = foundFor(id);
            if (f >= 0) return doMove(l, { p: "found", i: f });
        }
        var start = l.p === "tab" ? l.i + 1 : 0, empty = -1;
        for (var n = 0; n < 7; n++) {
            var i = (start + n) % 7;
            if (l.p === "tab" && i === l.i) continue;
            if (!canTab(id, i)) continue;
            if (G.tab[i].length) return doMove(l, { p: "tab", i: i });
            if (empty < 0) empty = i;
        }
        // król z dna kolumny na pustą kolumnę to pusty ruch
        if (empty >= 0 && !(l.p === "tab" && l.k === 0)) return doMove(l, { p: "tab", i: empty });
        nope(id);
    }

    function tap(id) {
        var l = loc[id];
        if (l.p === "stock") return draw();
        if (isMovable(id)) autoMove(id);
    }

    function undo() {
        if (!history.length || G.done) return;
        var h = JSON.parse(history.pop());
        G.stock = h.stock; G.waste = h.waste; G.found = h.found; G.tab = h.tab; G.up = h.up; G.moves = h.moves;
        save();
        render();
    }

    function canAutoFinish() {
        if (G.stock.length || G.waste.length) return false;
        return G.tab.every(function (c) { return c.every(function (id) { return G.up[id]; }); });
    }

    var finishing = null;
    function autoFinish() {
        if (finishing || !canAutoFinish()) return;
        finishing = setInterval(function () {
            var best = -1;
            G.tab.forEach(function (c) {
                if (!c.length) return;
                var id = c[c.length - 1];
                if (foundFor(id) >= 0 && (best < 0 || rank(id) < rank(best))) best = id;
            });
            if (best < 0) { clearInterval(finishing); finishing = null; return; }
            doMove(loc[best], { p: "found", i: foundFor(best) });
            if (G.done) { clearInterval(finishing); finishing = null; }
        }, reduceMotion ? 20 : 90);
    }

    function findHint() {
        var c, l, id, i;
        // 1) na fundament
        var tops = [];
        if (G.waste.length) tops.push(G.waste[G.waste.length - 1]);
        G.tab.forEach(function (col) { if (col.length) tops.push(col[col.length - 1]); });
        for (c = 0; c < tops.length; c++) if (foundFor(tops[c]) >= 0) return { id: tops[c] };
        // 2) z kolumny: cała odkryta część, jeśli odsłoni kartę albo zwolni kolumnę dla króla
        for (var t = 0; t < 7; t++) {
            var col = G.tab[t];
            var k = col.findIndex(function (x) { return G.up[x]; });
            if (k < 0) continue;
            id = col[k];
            if (k === 0 && rank(id) === 13) continue;
            for (i = 0; i < 7; i++) if (i !== t && canTab(id, i)) {
                if (!G.tab[i].length && k === 0) continue;
                return { id: id };
            }
        }
        // 3) ze stosu odkrytych
        if (G.waste.length) {
            id = G.waste[G.waste.length - 1];
            for (i = 0; i < 7; i++) if (canTab(id, i)) return { id: id };
        }
        if (G.stock.length || G.waste.length) return { stock: true };
        return null;
    }

    function hint() {
        if (G.done) return;
        var h = findHint();
        var el;
        if (!h) { toast("Brak ruchów. Cofnij albo zacznij od nowa."); return; }
        if (h.stock) {
            el = G.stock.length ? cardEls[G.stock[G.stock.length - 1]] : slotEls.stock;
            toast(G.stock.length ? "Dobierz z talii" : "Przełóż stos z powrotem do talii");
        } else el = cardEls[h.id];
        el.classList.remove("hint");
        void el.offsetWidth;
        el.classList.add("hint");
        setTimeout(function () { el.classList.remove("hint"); }, 1600);
    }

    function afterMove() {
        var total = G.found.reduce(function (a, f) { return a + f.length; }, 0);
        if (total === 52 && !G.done) win();
        save();
        render();
        if (!G.done && canAutoFinish() && !finishing) toast("Wszystkie karty odkryte: możesz dokończyć");
    }

    function win() {
        G.done = true;
        stopTimer();
        var st = loadStats(), p = st[G.mode];
        var t = Math.max(1, Math.floor(G.time));
        var record = !p.najCzas || t < p.najCzas;
        p.wygrane++;
        p.czas += t;
        if (record) p.najCzas = t;
        if (!p.najRuchy || G.moves < p.najRuchy) p.najRuchy = G.moves;
        st.seria++;
        st.najSeria = Math.max(st.najSeria, st.seria);
        store(KEY_STATS, st);
        winTextEl.textContent = "Czas " + fmt(t) + " · ruchy: " + G.moves + (record ? ". Nowy rekord!" : ".");
        toast("Wygrana!");
        if (!reduceMotion) {
            G.found.forEach(function (f, i) {
                f.forEach(function (id, k) {
                    var el = cardEls[id];
                    el.style.setProperty("--d", (k * 40 + i * 20) + "ms");
                    el.classList.add("cheer");
                    setTimeout(function () { el.classList.remove("cheer"); el.style.removeProperty("--d"); }, 1400);
                });
            });
        }
    }

    // ---------- nowa gra, zapis ----------
    function save() {
        store(KEY_STATE, {
            mode: G.mode, stock: G.stock, waste: G.waste, found: G.found, tab: G.tab,
            up: G.up.map(function (u) { return u ? 1 : 0; }).join(""),
            moves: G.moves, time: Math.floor(G.time), done: G.done, counted: G.counted
        });
    }

    function restore() {
        var d = load(KEY_STATE);
        if (!d || !Array.isArray(d.tab) || d.tab.length !== 7 || typeof d.up !== "string") return false;
        var all = [].concat(d.stock, d.waste, d.found[0], d.found[1], d.found[2], d.found[3], d.tab[0], d.tab[1], d.tab[2], d.tab[3], d.tab[4], d.tab[5], d.tab[6]);
        if (all.length !== 52) return false;
        G = {
            mode: d.mode === "3" ? "3" : "1", stock: d.stock, waste: d.waste, found: d.found, tab: d.tab,
            up: d.up.split("").map(function (c) { return c === "1"; }),
            moves: d.moves | 0, time: d.time | 0, done: !!d.done, counted: !!d.counted
        };
        if (G.done) winTextEl.textContent = "Czas " + fmt(G.time) + " · ruchy: " + G.moves + ".";
        return true;
    }

    function newGame(mode) {
        if (finishing) { clearInterval(finishing); finishing = null; }
        if (G && G.counted && !G.done) {
            var st = loadStats();
            st.seria = 0;
            store(KEY_STATS, st);
        }
        stopTimer();
        var deck = shuffle(Array.from({ length: 52 }, function (_, k) { return k; }));
        G = {
            mode: mode, stock: [], waste: [], found: [[], [], [], []], tab: [[], [], [], [], [], [], []],
            up: new Array(52).fill(false), moves: 0, time: 0, done: false, counted: false
        };
        var order = [];
        for (var r = 0; r < 7; r++) {
            for (var i = r; i < 7; i++) {
                var id = deck.pop();
                G.tab[i].push(id);
                if (i === r) G.up[id] = true;
                order.push(id);
            }
        }
        G.stock = deck;
        history = [];
        // rozdanie: wszystkie karty startują z talii
        board.classList.add("no-anim");
        G.tab.forEach(function (c) { c.forEach(function (id) { G.up[id] = false; }); });
        var tabTops = G.tab.map(function (c) { return c[c.length - 1]; });
        var realTab = G.tab;
        G.tab = [[], [], [], [], [], [], []];
        G.stock = deck.concat(order.slice().reverse());
        render();
        void board.offsetWidth;
        board.classList.remove("no-anim");
        G.stock = deck;
        G.tab = realTab;
        tabTops.forEach(function (id) { G.up[id] = true; });
        if (!reduceMotion) order.forEach(function (id, k) { cardEls[id].style.setProperty("--d", (k * 28) + "ms"); });
        save();
        render();
        setTimeout(function () { order.forEach(function (id) { cardEls[id].style.removeProperty("--d"); }); }, 28 * order.length + 500);
    }

    // ---------- zegar ----------
    var timerId = null, lastTick = 0;
    function startTimer() {
        stopTimer();
        lastTick = performance.now();
        timerId = setInterval(function () {
            var now = performance.now();
            if (!document.hidden) G.time += (now - lastTick) / 1000;
            lastTick = now;
            timeEl.textContent = fmt(G.time);
            if (Math.floor(G.time) % 5 === 0) save();
        }, 250);
    }
    function stopTimer() { if (timerId) clearInterval(timerId); timerId = null; }
    document.addEventListener("visibilitychange", function () { if (G && document.hidden) save(); });

    // ---------- przeciąganie ----------
    var drag = null;    // { ids, base[], dx, dy }
    var press = null;   // { id, x, y, pointerId }

    board.addEventListener("pointerdown", function (e) {
        if (e.button !== 0 || finishing) return;
        var el = e.target.closest(".pjs-card");
        if (!el) {
            var slot = e.target.closest(".pjs-slot");
            if (slot && slot.dataset.slot === "stock") press = { slot: true, x: e.clientX, y: e.clientY };
            return;
        }
        var id = +el.dataset.id;
        press = { id: id, x: e.clientX, y: e.clientY };
        if (isMovable(id)) {
            el.setPointerCapture(e.pointerId);
            e.preventDefault();
        }
    });

    board.addEventListener("pointermove", function (e) {
        if (!press || press.slot) return;
        var dx = e.clientX - press.x, dy = e.clientY - press.y;
        if (!drag) {
            if (Math.abs(dx) + Math.abs(dy) < 6 || !isMovable(press.id)) return;
            var ids = runFrom(loc[press.id]);
            drag = { ids: ids, base: ids.map(function (id) { return L.pos[id]; }) };
            ids.forEach(function (id, k) {
                cardEls[id].classList.add("dragging");
                cardEls[id].style.zIndex = 800 + k;
            });
        }
        drag.dx = dx; drag.dy = dy;
        drag.ids.forEach(function (id, k) {
            var b = drag.base[k];
            cardEls[id].style.transform = "translate(" + (b.x + dx) + "px," + (b.y + dy) + "px)";
        });
    });

    function overlap(ax, ay, bx, by, bw, bh) {
        var w = Math.min(ax + L.cw, bx + bw) - Math.max(ax, bx);
        var h = Math.min(ay + L.ch, by + bh) - Math.max(ay, by);
        return w > 0 && h > 0 ? w * h : 0;
    }

    function endDrag() {
        var d = drag;
        drag = null;
        d.ids.forEach(function (id) {
            var el = cardEls[id];
            el.classList.remove("dragging");
            el._x = d.base[0].x + d.dx; // pozycja startowa dla sprężystego powrotu
            el._y = d.base[0].y + d.dy;
        });
        var id = d.ids[0], l = loc[id];
        var x = d.base[0].x + d.dx, y = d.base[0].y + d.dy;
        var targets = [];
        if (d.ids.length === 1) {
            for (var i = 0; i < 4; i++) targets.push({ p: "found", i: i, a: overlap(x, y, L.col(3 + i), 0, L.cw, L.ch) });
        }
        for (i = 0; i < 7; i++) {
            var c = G.tab[i];
            var bottom = c.length ? L.pos[c[c.length - 1]].y + L.ch : L.tabTop + L.ch;
            targets.push({ p: "tab", i: i, a: overlap(x, y, L.col(i), L.tabTop, L.cw, bottom - L.tabTop) });
        }
        targets.sort(function (a, b) { return b.a - a.a; });
        for (i = 0; i < targets.length && targets[i].a > 0; i++) {
            var t = targets[i];
            if (t.p === l.p && t.i === l.i) break;
            if (t.p === "found" ? canFound(id, t.i) : canTab(id, t.i)) return doMove(l, t);
        }
        render();
    }

    board.addEventListener("pointerup", function (e) {
        if (!press) return;
        var p = press;
        press = null;
        if (drag) return endDrag();
        if (Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y) > 10) return;
        if (p.slot) return draw();
        tap(p.id);
    });
    board.addEventListener("pointercancel", function () {
        press = null;
        if (drag) { drag.ids.forEach(function (id) { cardEls[id].classList.remove("dragging"); }); drag = null; render(); }
    });

    board.addEventListener("keydown", function (e) {
        if (e.key !== "Enter" && e.key !== " ") return;
        var el = e.target.closest(".pjs-card");
        if (el) { e.preventDefault(); tap(+el.dataset.id); return; }
        if (e.target === slotEls.stock) { e.preventDefault(); draw(); }
    });
    document.addEventListener("keydown", function (e) {
        if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
        if (e.key === "z" || e.key === "Z") undo();
        else if (e.key === "h" || e.key === "H") hint();
        else if (e.key === "d" || e.key === "D") draw();
    });

    // ---------- przyciski ----------
    function confirmNew() {
        return !(G.counted && !G.done) || confirm("Zacząć nowe rozdanie? Obecna gra przepadnie i przerwie serię wygranych.");
    }
    undoBtn.addEventListener("click", undo);
    hintBtn.addEventListener("click", hint);
    finishBtn.addEventListener("click", autoFinish);
    newBtn.addEventListener("click", function () { if (confirmNew()) newGame(G.mode); });
    document.getElementById("pjsAgain").addEventListener("click", function () { newGame(G.mode); });
    modeBtns.forEach(function (b) {
        b.addEventListener("click", function () {
            if (b.dataset.draw === G.mode || !confirmNew()) return;
            newGame(b.dataset.draw);
        });
    });
    document.getElementById("pjsStatReset").addEventListener("click", function () {
        if (!confirm("Wyzerować statystyki Pasjansa?")) return;
        try { localStorage.removeItem(KEY_STATS); } catch (e) { /* */ }
        if (!G.done) G.counted = false;
        renderStats();
        toast("Statystyki wyzerowane");
    });

    var lastW = 0;
    new ResizeObserver(function () {
        if (board.clientWidth === lastW) return;
        lastW = board.clientWidth;
        board.classList.add("no-anim");
        render();
        requestAnimationFrame(function () { board.classList.remove("no-anim"); });
    }).observe(board);

    // ---------- start ----------
    buildCards();
    if (restore()) {
        board.classList.add("no-anim");
        render();
        requestAnimationFrame(function () { board.classList.remove("no-anim"); });
        if (G.counted && !G.done) startTimer();
    } else {
        newGame("1");
    }
})();
