// Wąż: płynny ruch (interpolacja między krokami), kolejka skrętów, przenikanie przez ściany, statystyki.
(function () {
    "use strict";

    var KEY_STATS = "waz-statystyki";
    var KEY_SETTINGS = "waz-ustawienia";
    var N = 20;
    var SPEEDS = {
        wolno: { name: "Wolno", ms: 150 },
        normalnie: { name: "Normalnie", ms: 110 },
        szybko: { name: "Szybko", ms: 78 }
    };

    var wrap = document.getElementById("wazWrap");
    var canvas = document.getElementById("wazCanvas");
    var ctx = canvas.getContext("2d");
    var overlay = document.getElementById("wazOverlay");
    var ovTitle = document.getElementById("wazOvTitle");
    var ovText = document.getElementById("wazOvText");
    var ovBtn = document.getElementById("wazOvBtn");
    var scoreEl = document.getElementById("wazScore");
    var bestEl = document.getElementById("wazBest");
    var pauseBtn = document.getElementById("wazPause");
    var wallsEl = document.getElementById("wazWalls");
    var toastEl = document.getElementById("toast");
    var speedBtns = Array.prototype.slice.call(document.querySelectorAll("[data-speed]"));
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

    // ---------- ustawienia i statystyki ----------
    var settings = load(KEY_SETTINGS) || {};
    if (!SPEEDS[settings.speed]) settings.speed = "normalnie";
    settings.walls = settings.walls !== false;

    function statKey(speed) { return speed + (settings.walls ? "" : "-bez-scian"); }
    function loadStats() {
        var st = load(KEY_STATS) || {};
        st.tryby = st.tryby || {};
        st.zjedzone = st.zjedzone | 0;
        st.gry = st.gry | 0;
        return st;
    }
    function modeStats(st, speed) {
        var p = st.tryby[statKey(speed)] || {};
        return { gry: p.gry | 0, rekord: p.rekord | 0, suma: p.suma | 0 };
    }
    function renderStats() {
        var st = loadStats();
        var rows = Object.keys(SPEEDS).map(function (s) {
            var p = modeStats(st, s);
            return "<tr" + (s === settings.speed ? ' class="is-current"' : "") + '><th scope="row">' + SPEEDS[s].name + "</th><td>" +
                p.gry + "</td><td>" + (p.rekord || "—") + "</td><td>" + (p.gry ? (p.suma / p.gry).toFixed(1).replace(".", ",") : "—") + "</td></tr>";
        });
        document.getElementById("wazStatRows").innerHTML = rows.join("");
        document.getElementById("wazStatMode").textContent = settings.walls ? "ze ścianami" : "bez ścian";
        var cur = modeStats(st, settings.speed);
        document.getElementById("wazStatBest").textContent = cur.rekord;
        document.getElementById("wazStatBestNote").textContent = SPEEDS[settings.speed].name.toLowerCase() + ", " + (settings.walls ? "ze ścianami" : "bez ścian");
        document.getElementById("wazStatGames").textContent = st.gry;
        document.getElementById("wazStatEaten").textContent = st.zjedzone;
        bestEl.textContent = cur.rekord;
    }

    // ---------- stan gry ----------
    var state = "ready";     // ready | playing | paused | over
    var snake, prev, dir, queue, food, score, interval, acc, deathT;

    function reset() {
        var y = Math.floor(N / 2);
        snake = [{ x: 6, y: y }, { x: 5, y: y }, { x: 4, y: y }];
        prev = snake.map(function (p) { return { x: p.x, y: p.y }; });
        dir = { x: 1, y: 0 };
        queue = [];
        score = 0;
        interval = SPEEDS[settings.speed].ms;
        acc = 0;
        deathT = 0;
        placeFood();
        scoreEl.textContent = 0;
    }

    function placeFood() {
        var free = [];
        for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
            if (!snake.some(function (s) { return s.x === x && s.y === y; })) free.push({ x: x, y: y });
        }
        food = free.length ? free[Math.floor(Math.random() * free.length)] : null;
        food && (food.born = performance.now());
    }

    function turn(nx, ny) {
        if (state === "over") return;
        var q = queue.length ? queue[queue.length - 1] : dir;
        var useless = (nx === -q.x && ny === -q.y) || (nx === q.x && ny === q.y);
        if (!useless && queue.length < 3) queue.push({ x: nx, y: ny });
        if (state === "ready" || state === "paused") start();
    }

    function start() {
        if (state === "over") reset();
        state = "playing";
        overlay.hidden = true;
        pauseBtn.disabled = false;
        pauseBtn.textContent = "Pauza";
        last = performance.now();
    }

    function pause() {
        if (state !== "playing") return;
        state = "paused";
        showOverlay("Pauza", "Naciśnij strzałkę albo spację, żeby grać dalej.", "Graj dalej");
        pauseBtn.textContent = "Wznów";
    }

    function showOverlay(title, text, btn) {
        ovTitle.textContent = title;
        ovText.textContent = text;
        ovBtn.textContent = btn;
        overlay.hidden = false;
    }

    function step() {
        prev = snake.map(function (p) { return { x: p.x, y: p.y }; });
        if (queue.length) dir = queue.shift();
        var head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
        if (!settings.walls) {
            head.x = (head.x + N) % N;
            head.y = (head.y + N) % N;
        } else if (head.x < 0 || head.y < 0 || head.x >= N || head.y >= N) {
            return die();
        }
        var eating = food && head.x === food.x && head.y === food.y;
        // ogon ustępuje miejsca w tym samym kroku, chyba że wąż rośnie
        var body = eating ? snake : snake.slice(0, -1);
        if (body.some(function (s) { return s.x === head.x && s.y === head.y; })) return die();
        snake.unshift(head);
        if (eating) {
            score++;
            scoreEl.textContent = score;
            interval = Math.max(SPEEDS[settings.speed].ms * 0.55, interval - 1.6);
            placeFood();
            if (!food) return die(true);
        } else {
            snake.pop();
        }
    }

    function die(full) {
        state = "over";
        deathT = performance.now();
        pauseBtn.disabled = true;
        var st = loadStats(), key = statKey(settings.speed);
        var p = modeStats(st, settings.speed);
        var record = score > p.rekord;
        p.gry++;
        p.suma += score;
        if (record) p.rekord = score;
        st.tryby[key] = p;
        st.gry++;
        st.zjedzone += score;
        store(KEY_STATS, st);
        renderStats();
        if (!reduceMotion) {
            wrap.classList.remove("shake");
            void wrap.offsetWidth;
            wrap.classList.add("shake");
        }
        setTimeout(function () {
            showOverlay(full ? "Cała plansza!" : "Koniec gry", "Wynik: " + score + (record && score ? ". Nowy rekord!" : "."), "Zagraj ponownie");
            if (record && score) toast("Nowy rekord: " + score);
        }, reduceMotion ? 0 : 450);
    }

    // ---------- rysowanie ----------
    var colors = {};
    function readColors() {
        var cs = getComputedStyle(document.documentElement);
        ["--color-paper", "--color-paper-2", "--color-ink", "--color-muted", "--color-rule", "--color-error"].forEach(function (n) {
            colors[n] = cs.getPropertyValue(n).trim();
        });
    }
    readColors();
    new MutationObserver(readColors).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", readColors);

    var size = 0, dpr = 1;
    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        size = wrap.clientWidth;
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
    }
    new ResizeObserver(resize).observe(wrap);
    resize();

    function draw(now) {
        var c = size / N;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = colors["--color-paper"];
        ctx.fillRect(0, 0, size, size);
        // kropki siatki
        ctx.fillStyle = colors["--color-rule"];
        for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
            ctx.beginPath();
            ctx.arc((x + 0.5) * c, (y + 0.5) * c, Math.max(1, c * 0.05), 0, Math.PI * 2);
            ctx.fill();
        }
        // jedzenie: pojawia się sprężyście i lekko pulsuje
        if (food) {
            var age = Math.max(0, Math.min(1, (now - food.born) / 320));
            var pop = reduceMotion ? 1 : Math.max(0, 1 - Math.pow(1 - age, 3) * Math.cos(age * 7));
            var pulse = reduceMotion ? 1 : 1 + Math.sin(now / 260) * 0.06;
            ctx.fillStyle = colors["--color-error"];
            ctx.beginPath();
            ctx.arc((food.x + 0.5) * c, (food.y + 0.5) * c, c * 0.32 * pop * pulse, 0, Math.PI * 2);
            ctx.fill();
        }
        // wąż: interpolacja między poprzednim a bieżącym krokiem
        var t = state === "playing" && !reduceMotion ? Math.min(1, acc / interval) : 1;
        var pts = snake.map(function (s, i) {
            var p = prev[i] || prev[prev.length - 1];
            if (Math.abs(p.x - s.x) > 1 || Math.abs(p.y - s.y) > 1) return { x: s.x, y: s.y, jump: true };
            return { x: p.x + (s.x - p.x) * t, y: p.y + (s.y - p.y) * t };
        });
        var dead = state === "over";
        ctx.strokeStyle = dead ? colors["--color-muted"] : colors["--color-ink"];
        ctx.lineWidth = c * 0.7;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        pts.forEach(function (p, i) {
            var X = (p.x + 0.5) * c, Y = (p.y + 0.5) * c;
            var gap = i > 0 && (Math.abs(pts[i - 1].x - p.x) > 1.01 || Math.abs(pts[i - 1].y - p.y) > 1.01);
            if (i === 0 || gap) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
            if (i === 0) ctx.lineTo(X + 0.01, Y);
        });
        ctx.stroke();
        // oczy
        var h = pts[0], hx = (h.x + 0.5) * c, hy = (h.y + 0.5) * c;
        var fx = dir.x, fy = dir.y;
        ctx.fillStyle = colors["--color-paper"];
        [-1, 1].forEach(function (side) {
            var ex = hx + fx * c * 0.12 - fy * side * c * 0.17;
            var ey = hy + fy * c * 0.12 + fx * side * c * 0.17;
            ctx.beginPath();
            ctx.arc(ex, ey, c * 0.08, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    // ---------- pętla ----------
    var last = performance.now();
    function frame(now) {
        requestAnimationFrame(frame);
        var dt = Math.min(100, now - last);
        last = now;
        if (state === "playing") {
            acc += dt;
            while (acc >= interval && state === "playing") {
                acc -= interval;
                step();
            }
        }
        draw(now);
    }

    // ---------- sterowanie ----------
    var KEYS = {
        ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
        w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0]
    };
    document.addEventListener("keydown", function (e) {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        var t = e.target;
        if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
        var k = KEYS[e.key];
        if (k) {
            e.preventDefault();
            if (state === "over") return;
            turn(k[0], k[1]);
            return;
        }
        if (e.key === " " || e.key === "p" || e.key === "P" || e.key === "Enter") {
            if (t && t.tagName === "BUTTON" && e.key !== "p" && e.key !== "P") return;
            e.preventDefault();
            primary();
        }
    });

    function primary() {
        if (state === "playing") pause();
        else if (state === "over") { reset(); start(); }
        else start();
    }

    // przeciągnięcie palcem po planszy
    var sw = null;
    wrap.addEventListener("pointerdown", function (e) {
        if (e.target.closest("button")) return;
        sw = { x: e.clientX, y: e.clientY };
    });
    wrap.addEventListener("pointermove", function (e) {
        if (!sw) return;
        var dx = e.clientX - sw.x, dy = e.clientY - sw.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
        if (Math.abs(dx) > Math.abs(dy)) turn(dx > 0 ? 1 : -1, 0); else turn(0, dy > 0 ? 1 : -1);
        sw = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener("pointerup", function () { sw = null; });

    Array.prototype.forEach.call(document.querySelectorAll("[data-dir]"), function (b) {
        b.addEventListener("pointerdown", function (e) {
            e.preventDefault();
            var d = b.dataset.dir.split(",").map(Number);
            if (state === "over") { reset(); start(); }
            turn(d[0], d[1]);
        });
    });

    ovBtn.addEventListener("click", primary);
    pauseBtn.addEventListener("click", function () { state === "playing" ? pause() : start(); });
    document.getElementById("wazNew").addEventListener("click", function () {
        reset();
        state = "ready";
        pauseBtn.disabled = true;
        pauseBtn.textContent = "Pauza";
        showOverlay("Wąż", "Naciśnij strzałkę, przeciągnij palcem po planszy albo kliknij Start.", "Start");
    });
    document.addEventListener("visibilitychange", function () { if (document.hidden) pause(); });

    function applySettings() {
        speedBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.speed === settings.speed ? "true" : "false"); });
        wallsEl.checked = !settings.walls;
        store(KEY_SETTINGS, settings);
        renderStats();
    }
    speedBtns.forEach(function (b) {
        b.addEventListener("click", function () {
            if (state === "playing") pause();
            settings.speed = b.dataset.speed;
            applySettings();
            if (state !== "over") { reset(); state = "ready"; pauseBtn.disabled = true; showOverlay("Wąż", "Prędkość: " + SPEEDS[settings.speed].name.toLowerCase() + ". Naciśnij strzałkę albo Start.", "Start"); }
        });
    });
    wallsEl.addEventListener("change", function () {
        settings.walls = !wallsEl.checked;
        applySettings();
        if (state === "playing" || state === "paused") { reset(); state = "ready"; pauseBtn.disabled = true; showOverlay("Wąż", settings.walls ? "Ściany kończą grę." : "Wąż przechodzi przez ściany na drugą stronę.", "Start"); }
    });
    document.getElementById("wazStatReset").addEventListener("click", function () {
        if (!confirm("Wyzerować statystyki Węża?")) return;
        try { localStorage.removeItem(KEY_STATS); } catch (e) { /* */ }
        renderStats();
        toast("Statystyki wyzerowane");
    });

    reset();
    applySettings();
    pauseBtn.disabled = true;
    requestAnimationFrame(frame);
})();
