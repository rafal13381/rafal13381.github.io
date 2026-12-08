// Memory: czarno-białe karty z figurami, cztery rozmiary planszy, czas, ruchy, statystyki.
(function () {
    "use strict";

    var KEY_STATS = "memory-statystyki";
    var KEY_LEVEL = "memory-poziom";
    var LEVELS = {
        latwy: { name: "Łatwy", cols: 4, rows: 3 },
        sredni: { name: "Średni", cols: 4, rows: 4 },
        trudny: { name: "Trudny", cols: 5, rows: 4 },
        ekspert: { name: "Ekspert", cols: 6, rows: 6 }
    };
    // 18 figur: każda jest albo wypełniona, albo obrysowana; ta sama figura w obu wersjach to dwie różne karty
    var F = 'fill="currentColor"', O = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"';
    var SHAPES = [
        { n: "koło", s: '<circle cx="12" cy="12" r="8" ' + F + "/>" },
        { n: "okrąg", s: '<circle cx="12" cy="12" r="7.5" ' + O + "/>" },
        { n: "kwadrat", s: '<rect x="5" y="5" width="14" height="14" rx="1.5" ' + F + "/>" },
        { n: "pusty kwadrat", s: '<rect x="5.5" y="5.5" width="13" height="13" rx="1.5" ' + O + "/>" },
        { n: "trójkąt", s: '<path d="M12 4 21 19.5H3z" ' + F + "/>" },
        { n: "pusty trójkąt", s: '<path d="M12 4.5 20.5 19H3.5z" ' + O + "/>" },
        { n: "romb", s: '<path d="M12 3 20 12 12 21 4 12z" ' + F + "/>" },
        { n: "pusty romb", s: '<path d="M12 3.5 19.5 12 12 20.5 4.5 12z" ' + O + "/>" },
        { n: "gwiazda", s: '<path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z" ' + F + "/>" },
        { n: "pusta gwiazda", s: '<path d="m12 3.5 2.5 5.4 5.8.7-4.3 4 1.1 5.8L12 16.6l-5.1 2.8 1.1-5.8-4.3-4 5.8-.7z" ' + O + "/>" },
        { n: "serce", s: '<path d="M12 20.5S3 15.2 3 9.2A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 9 2.2c0 6-9 11.3-9 11.3z" ' + F + "/>" },
        { n: "puste serce", s: '<path d="M12 20S3.5 15 3.5 9.3A4.4 4.4 0 0 1 12 7.4a4.4 4.4 0 0 1 8.5 1.9C20.5 15 12 20 12 20z" ' + O + "/>" },
        { n: "plus", s: '<path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z" ' + F + "/>" },
        { n: "sześciokąt", s: '<path d="M12 3.5 19.5 7.8v8.4L12 20.5l-7.5-4.3V7.8z" ' + O + "/>" },
        { n: "księżyc", s: '<path d="M15 3a9 9 0 1 0 6 15.5A7.5 7.5 0 0 1 15 3z" ' + F + "/>" },
        { n: "błyskawica", s: '<path d="M13.5 2 4.5 14h7l-1 8 9-12h-7z" ' + F + "/>" },
        { n: "kropla", s: '<path d="M12 3.5s-6 6.8-6 10.8a6 6 0 0 0 12 0c0-4-6-10.8-6-10.8z" ' + O + "/>" },
        { n: "półkole", s: '<path d="M4 15a8 8 0 0 1 16 0z" ' + F + "/>" }
    ];

    var gridEl = document.getElementById("memGrid");
    var timeEl = document.getElementById("memTime");
    var movesEl = document.getElementById("memMoves");
    var pairsEl = document.getElementById("memPairs");
    var winEl = document.getElementById("memWin");
    var winTextEl = document.getElementById("memWinText");
    var toastEl = document.getElementById("toast");
    var levelBtns = Array.prototype.slice.call(document.querySelectorAll("[data-level]"));
    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function store(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* brak pamięci */ } }
    function load(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }
    var toastTimer = null;
    function toast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 2000);
    }
    function fmt(sec) {
        sec = Math.floor(sec);
        return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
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
        Object.keys(LEVELS).forEach(function (l) {
            var p = st[l] || {};
            st[l] = { gry: p.gry | 0, wygrane: p.wygrane | 0, czas: p.czas | 0, najCzas: p.najCzas | 0, najRuchy: p.najRuchy | 0 };
        });
        return st;
    }
    function renderStats() {
        var st = loadStats(), gry = 0, wygrane = 0;
        document.getElementById("memStatRows").innerHTML = Object.keys(LEVELS).map(function (l) {
            var p = st[l];
            gry += p.gry; wygrane += p.wygrane;
            return "<tr" + (l === level ? ' class="is-current"' : "") + '><th scope="row">' + LEVELS[l].name + "</th><td>" + p.gry + "</td><td>" + p.wygrane +
                "</td><td>" + (p.najCzas ? fmt(p.najCzas) : "—") + "</td><td>" + (p.najRuchy || "—") + "</td></tr>";
        }).join("");
        document.getElementById("memStatWon").textContent = wygrane;
        document.getElementById("memStatWonOf").textContent = "z " + gry + " rozpoczętych";
        var cur = st[level];
        document.getElementById("memStatBest").textContent = cur.najCzas ? fmt(cur.najCzas) : "—";
        document.getElementById("memStatBestNote").textContent = "poziom " + LEVELS[level].name.toLowerCase();
        document.getElementById("memStatMoves").textContent = cur.najRuchy || "—";
        document.getElementById("memStatMovesNote").textContent = "minimum to " + (LEVELS[level].cols * LEVELS[level].rows / 2);
    }

    // ---------- gra ----------
    var level = LEVELS[load(KEY_LEVEL)] ? load(KEY_LEVEL) : "sredni";
    var cards = [], open = [], matched = 0, moves = 0, time = 0, counted = false, done = false;
    var timerId = null, lastTick = 0, flipBackTimer = null;

    function newGame(l) {
        if (l) { level = l; store(KEY_LEVEL, l); }
        stopTimer();
        clearTimeout(flipBackTimer);
        var L = LEVELS[level], pairs = L.cols * L.rows / 2;
        var picks = shuffle(SHAPES.map(function (_, i) { return i; })).slice(0, pairs);
        var deck = shuffle(picks.concat(picks));
        open = []; matched = 0; moves = 0; time = 0; counted = false; done = false;
        gridEl.style.setProperty("--cols", L.cols);
        gridEl.style.setProperty("--rows", L.rows);
        gridEl.dataset.level = level;
        gridEl.innerHTML = "";
        cards = deck.map(function (shape, i) {
            var b = document.createElement("button");
            b.type = "button";
            b.className = "mem-card";
            b.dataset.i = i;
            b.style.setProperty("--d", reduceMotion ? "0ms" : (i * 18) + "ms");
            b.setAttribute("aria-label", "Karta " + (i + 1) + ", zakryta");
            b.innerHTML = '<span class="mem-inner"><span class="mem-face mem-back"></span><span class="mem-face mem-front">' +
                '<svg viewBox="0 0 24 24" aria-hidden="true">' + SHAPES[shape].s + "</svg></span></span>";
            gridEl.appendChild(b);
            return { el: b, shape: shape, up: false, done: false };
        });
        gridEl.classList.remove("enter");
        void gridEl.offsetWidth;
        gridEl.classList.add("enter");
        render();
    }

    function render() {
        var L = LEVELS[level];
        timeEl.textContent = fmt(time);
        movesEl.textContent = moves;
        pairsEl.textContent = matched + "/" + (L.cols * L.rows / 2);
        winEl.hidden = !done;
        levelBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.level === level ? "true" : "false"); });
        renderStats();
    }

    function setUp(c, up) {
        c.up = up;
        c.el.classList.toggle("up", up);
        c.el.setAttribute("aria-label", "Karta " + (+c.el.dataset.i + 1) + ", " + (up ? SHAPES[c.shape].n : "zakryta"));
    }

    function flipBack() {
        clearTimeout(flipBackTimer);
        open.forEach(function (c) { if (!c.done) setUp(c, false); });
        open = [];
    }

    function pick(i) {
        var c = cards[i];
        if (done || c.done || c.up) return;
        // trzecia karta od razu zakrywa nietrafioną parę
        if (open.length === 2) flipBack();
        if (!counted) {
            counted = true;
            var st = loadStats();
            st[level].gry++;
            store(KEY_STATS, st);
            startTimer();
        }
        setUp(c, true);
        open.push(c);
        if (open.length < 2) return;
        moves++;
        var a = open[0], b = open[1];
        if (a.shape === b.shape) {
            a.done = b.done = true;
            [a, b].forEach(function (x) { x.el.classList.add("matched"); x.el.setAttribute("aria-disabled", "true"); });
            open = [];
            matched++;
            if (matched === cards.length / 2) win();
        } else {
            [a, b].forEach(function (x) {
                x.el.classList.remove("miss");
                void x.el.offsetWidth;
                x.el.classList.add("miss");
            });
            flipBackTimer = setTimeout(flipBack, 900);
        }
        render();
    }

    function win() {
        done = true;
        stopTimer();
        var st = loadStats(), p = st[level], t = Math.max(1, Math.floor(time));
        var record = !p.najCzas || t < p.najCzas;
        p.wygrane++;
        p.czas += t;
        if (record) p.najCzas = t;
        if (!p.najRuchy || moves < p.najRuchy) p.najRuchy = moves;
        store(KEY_STATS, st);
        winTextEl.textContent = "Czas " + fmt(t) + " · ruchy: " + moves + (record ? ". Nowy rekord!" : ".");
        toast("Wszystkie pary!");
    }

    function startTimer() {
        stopTimer();
        lastTick = performance.now();
        timerId = setInterval(function () {
            var now = performance.now();
            if (!document.hidden) time += (now - lastTick) / 1000;
            lastTick = now;
            timeEl.textContent = fmt(time);
        }, 250);
    }
    function stopTimer() { if (timerId) clearInterval(timerId); timerId = null; }

    gridEl.addEventListener("click", function (e) {
        var b = e.target.closest(".mem-card");
        if (b) pick(+b.dataset.i);
    });
    // strzałki przesuwają fokus po siatce
    gridEl.addEventListener("keydown", function (e) {
        var b = e.target.closest(".mem-card");
        if (!b) return;
        var cols = LEVELS[level].cols, i = +b.dataset.i, n = cards.length;
        var d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
        if (d === undefined) return;
        e.preventDefault();
        var j = i + d;
        if (j >= 0 && j < n) cards[j].el.focus();
    });

    function confirmNew() {
        return !(counted && !done) || confirm("Zacząć od nowa? Obecna gra przepadnie.");
    }
    levelBtns.forEach(function (b) {
        b.addEventListener("click", function () { if (confirmNew()) newGame(b.dataset.level); });
    });
    document.getElementById("memNew").addEventListener("click", function () { if (confirmNew()) newGame(); });
    document.getElementById("memAgain").addEventListener("click", function () { newGame(); });
    document.getElementById("memStatReset").addEventListener("click", function () {
        if (!confirm("Wyzerować statystyki Memory?")) return;
        try { localStorage.removeItem(KEY_STATS); } catch (e) { /* */ }
        if (!done) counted = false;
        renderStats();
        toast("Statystyki wyzerowane");
    });

    newGame();
})();
