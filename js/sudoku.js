// Sudoku: generator z jednoznacznym rozwiązaniem, notatki, cofanie, podpowiedzi, zapis w localStorage.
(function () {
    "use strict";

    var KEY_STATE = "sudoku-stan";
    var KEY_BEST = "sudoku-rekordy";
    var KEY_STATS = "sudoku-statystyki";
    // liczba podanych cyfr na poziom (mniej = trudniej)
    var LEVELS = {
        latwy: { name: "Łatwy", givens: 40 },
        sredni: { name: "Średni", givens: 33 },
        trudny: { name: "Trudny", givens: 28 },
        ekspert: { name: "Ekspert", givens: 24 }
    };

    // ---------- solver na maskach bitowych ----------
    var ROW = [], COL = [], BOX = [], PEERS = [];
    for (var i = 0; i < 81; i++) {
        ROW[i] = Math.floor(i / 9);
        COL[i] = i % 9;
        BOX[i] = Math.floor(ROW[i] / 3) * 3 + Math.floor(COL[i] / 3);
    }
    for (i = 0; i < 81; i++) {
        PEERS[i] = [];
        for (var j = 0; j < 81; j++) {
            if (j !== i && (ROW[j] === ROW[i] || COL[j] === COL[i] || BOX[j] === BOX[i])) PEERS[i].push(j);
        }
    }

    function bitCount(m) { var c = 0; while (m) { m &= m - 1; c++; } return c; }

    function shuffle(a) {
        for (var k = a.length - 1; k > 0; k--) {
            var r = Math.floor(Math.random() * (k + 1));
            var t = a[k]; a[k] = a[r]; a[r] = t;
        }
        return a;
    }

    // Zwraca liczbę rozwiązań (najwyżej limit). Gdy fill=true i random=true, wypełnia grid losowym rozwiązaniem.
    function solve(grid, limit, random) {
        var rows = new Array(9).fill(0), cols = new Array(9).fill(0), boxes = new Array(9).fill(0);
        for (var c = 0; c < 81; c++) {
            var v = grid[c];
            if (v) {
                var bit = 1 << v;
                if ((rows[ROW[c]] | cols[COL[c]] | boxes[BOX[c]]) & bit) return 0;
                rows[ROW[c]] |= bit; cols[COL[c]] |= bit; boxes[BOX[c]] |= bit;
            }
        }
        var count = 0;
        var g = grid.slice();
        function rec() {
            // komórka z najmniejszą liczbą kandydatów
            var best = -1, bestMask = 0, bestN = 10;
            for (var c = 0; c < 81; c++) {
                if (g[c]) continue;
                var mask = ~(rows[ROW[c]] | cols[COL[c]] | boxes[BOX[c]]) & 0x3fe;
                var n = bitCount(mask);
                if (n < bestN) { best = c; bestMask = mask; bestN = n; if (n <= 1) break; }
            }
            if (best < 0) {
                count++;
                if (random) for (var k = 0; k < 81; k++) grid[k] = g[k];
                return count >= limit;
            }
            if (!bestN) return false;
            var digits = [];
            for (var d = 1; d <= 9; d++) if (bestMask & (1 << d)) digits.push(d);
            if (random) shuffle(digits);
            for (var q = 0; q < digits.length; q++) {
                var b = 1 << digits[q];
                g[best] = digits[q];
                rows[ROW[best]] |= b; cols[COL[best]] |= b; boxes[BOX[best]] |= b;
                if (rec()) return true;
                rows[ROW[best]] &= ~b; cols[COL[best]] &= ~b; boxes[BOX[best]] &= ~b;
            }
            g[best] = 0;
            return false;
        }
        rec();
        return count;
    }

    function generate(level) {
        var target = LEVELS[level].givens;
        var bestPuzzle = null, bestGivens = 82, solution;
        // kilka prób; bierzemy najbliższą celu
        for (var attempt = 0; attempt < 6 && bestGivens > target; attempt++) {
            var full = new Array(81).fill(0);
            solve(full, 1, true);
            var puzzle = full.slice();
            var givens = 81;
            var order = shuffle(Array.from({ length: 81 }, function (_, k) { return k; }));
            for (var k = 0; k < order.length && givens > target; k++) {
                var c = order[k], m = 80 - c; // symetria środkowa
                if (!puzzle[c]) continue;
                var a = puzzle[c], b = puzzle[m];
                puzzle[c] = 0; puzzle[m] = 0;
                if (solve(puzzle, 2, false) !== 1) { puzzle[c] = a; puzzle[m] = b; }
                else givens -= (c === m ? 1 : 2);
            }
            if (givens < bestGivens) { bestGivens = givens; bestPuzzle = puzzle; solution = full; }
        }
        return { puzzle: bestPuzzle, solution: solution };
    }

    // ---------- stan gry ----------
    var S = null;          // { level, puzzle, solution, values, notes, mistakes, hints, time, done }
    var selected = -1;
    var notesMode = false;
    var history = [];
    var timerId = null;
    var lastTick = 0;

    var boardEl = document.getElementById("sdkBoard");
    var padEl = document.getElementById("sdkPad");
    var timeEl = document.getElementById("sdkTime");
    var mistakesEl = document.getElementById("sdkMistakes");
    var levelEl = document.getElementById("sdkLevelName");
    var notesBtn = document.getElementById("sdkNotes");
    var undoBtn = document.getElementById("sdkUndo");
    var hintBtn = document.getElementById("sdkHint");
    var eraseBtn = document.getElementById("sdkErase");
    var errorsToggle = document.getElementById("sdkShowErrors");
    var bestEl = document.getElementById("sdkBest");
    var winEl = document.getElementById("sdkWin");
    var winTextEl = document.getElementById("sdkWinText");
    var toastEl = document.getElementById("toast");
    var levelBtns = Array.prototype.slice.call(document.querySelectorAll("[data-level]"));

    function store(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* brak pamięci */ } }
    function load(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }

    // ---------- statystyki ----------
    // { poziomy: { latwy: { gry, wygrane, czas, bezBledow } ... }, seria, najSeria }
    function loadStats() {
        var st = load(KEY_STATS) || {};
        st.poziomy = st.poziomy || {};
        Object.keys(LEVELS).forEach(function (l) {
            var p = st.poziomy[l] || {};
            st.poziomy[l] = { gry: p.gry | 0, wygrane: p.wygrane | 0, czas: p.czas | 0, bezBledow: p.bezBledow | 0 };
        });
        st.seria = st.seria | 0;
        st.najSeria = st.najSeria | 0;
        return st;
    }
    // pierwszy ruch gracza liczy planszę jako rozegraną
    function countGame() {
        if (S.counted) return;
        S.counted = true;
        var st = loadStats();
        st.poziomy[S.level].gry++;
        store(KEY_STATS, st);
    }
    function renderStats() {
        var st = loadStats(), bests = load(KEY_BEST) || {};
        var gry = 0, wygrane = 0, bez = 0;
        var rows = Object.keys(LEVELS).map(function (l) {
            var p = st.poziomy[l];
            gry += p.gry; wygrane += p.wygrane; bez += p.bezBledow;
            return "<tr" + (S && S.level === l ? ' class="is-current"' : "") + "><th scope=\"row\">" + LEVELS[l].name + "</th><td>" + p.gry + "</td><td>" + p.wygrane +
                "</td><td>" + (bests[l] ? fmt(bests[l]) : "—") + "</td><td>" + (p.wygrane ? fmt(p.czas / p.wygrane) : "—") + "</td></tr>";
        });
        document.getElementById("sdkStatRows").innerHTML = rows.join("");
        document.getElementById("sdkStatWon").textContent = wygrane;
        document.getElementById("sdkStatWonOf").textContent = "z " + gry + " rozpoczętych";
        document.getElementById("sdkStatRate").textContent = gry ? Math.round(wygrane / gry * 100) + "%" : "—";
        document.getElementById("sdkStatStreak").textContent = st.seria;
        document.getElementById("sdkStatStreakBest").textContent = "najdłuższa " + st.najSeria;
        document.getElementById("sdkStatPerfect").textContent = bez;
    }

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

    // ---------- plansza ----------
    var cells = [];
    function buildBoard() {
        for (var c = 0; c < 81; c++) {
            var el = document.createElement("button");
            el.type = "button";
            el.className = "sdk-cell";
            el.dataset.i = c;
            el.setAttribute("role", "gridcell");
            el.tabIndex = -1;
            if (COL[c] % 3 === 2 && COL[c] < 8) el.classList.add("edge-r");
            if (ROW[c] % 3 === 2 && ROW[c] < 8) el.classList.add("edge-b");
            el.innerHTML = '<span class="sdk-val"></span><span class="sdk-notes" aria-hidden="true">' +
                "<i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>";
            boardEl.appendChild(el);
            cells.push(el);
        }
        boardEl.addEventListener("click", function (e) {
            var el = e.target.closest(".sdk-cell");
            if (el) select(+el.dataset.i);
        });
    }

    function buildPad() {
        for (var d = 1; d <= 9; d++) {
            var b = document.createElement("button");
            b.type = "button";
            b.className = "sdk-key";
            b.dataset.d = d;
            b.innerHTML = '<span class="sdk-key-d">' + d + '</span><span class="sdk-key-left"></span>';
            padEl.appendChild(b);
        }
        padEl.addEventListener("click", function (e) {
            var b = e.target.closest(".sdk-key");
            if (b) input(+b.dataset.d);
        });
    }

    function isError(c) {
        return S.values[c] && !S.puzzle[c] && S.values[c] !== S.solution[c];
    }

    function render() {
        var selVal = selected >= 0 ? S.values[selected] : 0;
        var showErr = errorsToggle.checked;
        for (var c = 0; c < 81; c++) {
            var el = cells[c], v = S.values[c];
            var given = !!S.puzzle[c];
            el.classList.toggle("given", given);
            el.classList.toggle("sel", c === selected);
            el.classList.toggle("peer", selected >= 0 && c !== selected &&
                (ROW[c] === ROW[selected] || COL[c] === COL[selected] || BOX[c] === BOX[selected]));
            el.classList.toggle("same", !!selVal && v === selVal && c !== selected);
            el.classList.toggle("err", showErr && isError(c));
            el.firstChild.textContent = v || "";
            var notes = el.lastChild.children, nm = v ? 0 : S.notes[c];
            for (var d = 1; d <= 9; d++) {
                var on = !!(nm & (1 << d));
                notes[d - 1].textContent = on ? d : "";
                notes[d - 1].className = on && selVal === d ? "hit" : "";
            }
            var label = "Wiersz " + (ROW[c] + 1) + ", kolumna " + (COL[c] + 1) + ": " +
                (v ? v + (given ? ", podana" : "") : "pusta");
            el.setAttribute("aria-label", label);
            el.tabIndex = c === (selected >= 0 ? selected : 0) ? 0 : -1;
        }
        // licznik pozostałych cyfr
        var counts = new Array(10).fill(0);
        for (c = 0; c < 81; c++) if (S.values[c] && S.values[c] === S.solution[c]) counts[S.values[c]]++;
        Array.prototype.forEach.call(padEl.children, function (b) {
            var d = +b.dataset.d, left = 9 - counts[d];
            b.lastChild.textContent = left || "";
            b.classList.toggle("done", left === 0);
            b.setAttribute("aria-label", "Wpisz " + d + (left ? ", zostało " + left : ", wszystkie wpisane"));
            b.disabled = S.done;
        });
        mistakesEl.textContent = S.mistakes;
        levelEl.textContent = LEVELS[S.level].name;
        notesBtn.setAttribute("aria-pressed", notesMode ? "true" : "false");
        undoBtn.disabled = !history.length || S.done;
        hintBtn.disabled = S.done;
        eraseBtn.disabled = S.done;
        levelBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.level === S.level ? "true" : "false"); });
        var best = (load(KEY_BEST) || {})[S.level];
        bestEl.textContent = best ? fmt(best) : "—";
        winEl.hidden = !S.done;
        boardEl.classList.toggle("solved", S.done);
        timeEl.textContent = fmt(S.time);
        renderStats();
    }

    function select(c) {
        selected = c;
        render();
        cells[c].focus({ preventScroll: true });
    }

    function snapshot(c) {
        history.push({ c: c, v: S.values[c], n: S.notes.slice(), m: S.mistakes });
        if (history.length > 300) history.shift();
    }

    function input(d) {
        if (S.done || selected < 0 || S.puzzle[selected]) return;
        var c = selected;
        countGame();
        if (notesMode) {
            if (S.values[c]) return;
            snapshot(c);
            S.notes[c] ^= 1 << d;
        } else {
            if (S.values[c] === d) return;
            snapshot(c);
            S.values[c] = d;
            S.notes[c] = 0;
            if (d !== S.solution[c]) {
                S.mistakes++;
                if (errorsToggle.checked) toast("To nie ta cyfra");
            } else {
                // usuń notatkę d z sąsiadów
                PEERS[c].forEach(function (p) { S.notes[p] &= ~(1 << d); });
            }
        }
        afterMove();
    }

    function erase() {
        if (S.done || selected < 0 || S.puzzle[selected]) return;
        var c = selected;
        if (!S.values[c] && !S.notes[c]) return;
        countGame();
        snapshot(c);
        S.values[c] = 0;
        S.notes[c] = 0;
        afterMove();
    }

    function undo() {
        var h = history.pop();
        if (!h || S.done) return;
        S.values[h.c] = h.v;
        S.notes = h.n;
        S.mistakes = h.m;
        selected = h.c;
        afterMove();
    }

    function hint() {
        if (S.done) return;
        var c = selected;
        if (c < 0 || S.puzzle[c] || S.values[c] === S.solution[c]) {
            // pusta lub błędna komórka z najmniejszą liczbą kandydatów
            var empties = [];
            for (var k = 0; k < 81; k++) if (S.values[k] !== S.solution[k]) empties.push(k);
            if (!empties.length) return;
            c = empties[Math.floor(Math.random() * empties.length)];
        }
        countGame();
        snapshot(c);
        S.values[c] = S.solution[c];
        S.notes[c] = 0;
        S.hints++;
        S.time += 30;
        PEERS[c].forEach(function (p) { S.notes[p] &= ~(1 << S.solution[c]); });
        selected = c;
        toast("Podpowiedź: +30 s");
        afterMove();
        cells[c].classList.remove("pop");
        void cells[c].offsetWidth;
        cells[c].classList.add("pop");
    }

    function afterMove() {
        var solved = true;
        for (var c = 0; c < 81; c++) if (S.values[c] !== S.solution[c]) { solved = false; break; }
        if (solved) win();
        save();
        render();
    }

    function win() {
        S.done = true;
        stopTimer();
        var bests = load(KEY_BEST) || {};
        var record = !bests[S.level] || S.time < bests[S.level];
        if (record && !S.hints) { bests[S.level] = Math.floor(S.time); store(KEY_BEST, bests); }
        countGame();
        var st = loadStats(), p = st.poziomy[S.level];
        p.wygrane++;
        p.czas += Math.floor(S.time);
        if (!S.mistakes && !S.hints) p.bezBledow++;
        st.seria++;
        st.najSeria = Math.max(st.najSeria, st.seria);
        store(KEY_STATS, st);
        var parts = ["Czas " + fmt(S.time)];
        parts.push(S.mistakes ? "błędy: " + S.mistakes : "bez błędów");
        if (S.hints) parts.push("podpowiedzi: " + S.hints);
        winTextEl.textContent = parts.join(" · ") + (record && !S.hints ? ". Nowy rekord!" : ".");
        toast("Rozwiązane!");
    }

    function save() {
        store(KEY_STATE, {
            level: S.level, puzzle: S.puzzle.join(""), solution: S.solution.join(""),
            values: S.values.join(""), notes: S.notes, mistakes: S.mistakes, hints: S.hints,
            time: Math.floor(S.time), done: S.done, counted: !!S.counted
        });
    }

    function restore() {
        var d = load(KEY_STATE);
        if (!d || !LEVELS[d.level] || typeof d.puzzle !== "string" || d.puzzle.length !== 81) return false;
        var num = function (s) { return s.split("").map(Number); };
        S = {
            level: d.level, puzzle: num(d.puzzle), solution: num(d.solution), values: num(d.values),
            notes: Array.isArray(d.notes) && d.notes.length === 81 ? d.notes : new Array(81).fill(0),
            mistakes: d.mistakes | 0, hints: d.hints | 0, time: d.time | 0, done: !!d.done
        };
        S.counted = "counted" in d ? !!d.counted : S.values.some(function (v, c) { return v && !S.puzzle[c]; });
        if (S.done) winTextEl.textContent = "Czas " + fmt(S.time) + ". Wybierz poziom, żeby zacząć nową grę.";
        return true;
    }

    function newGame(level) {
        if (S && S.counted && !S.done) {
            var st = loadStats();
            st.seria = 0;
            store(KEY_STATS, st);
        }
        boardEl.setAttribute("aria-busy", "true");
        // generowanie bywa chwilę dłuższe na „Ekspercie”; daj przeglądarce narysować stan
        setTimeout(function () {
            var g = generate(level);
            S = {
                level: level, puzzle: g.puzzle, solution: g.solution, values: g.puzzle.slice(),
                notes: new Array(81).fill(0), mistakes: 0, hints: 0, time: 0, done: false, counted: false
            };
            history = [];
            selected = -1;
            for (var c = 0; c < 81; c++) if (!S.puzzle[c]) { selected = c; break; }
            boardEl.removeAttribute("aria-busy");
            boardEl.classList.remove("enter");
            void boardEl.offsetWidth;
            boardEl.classList.add("enter");
            save();
            render();
            startTimer();
        }, 20);
    }

    // ---------- zegar ----------
    function startTimer() {
        stopTimer();
        if (S.done) return;
        lastTick = performance.now();
        timerId = setInterval(function () {
            if (document.hidden) { lastTick = performance.now(); return; }
            var now = performance.now();
            S.time += (now - lastTick) / 1000;
            lastTick = now;
            timeEl.textContent = fmt(S.time);
            if (Math.floor(S.time) % 5 === 0) save();
        }, 250);
    }
    function stopTimer() { if (timerId) clearInterval(timerId); timerId = null; }
    document.addEventListener("visibilitychange", function () { if (S && !S.done && document.hidden) save(); });

    // ---------- klawiatura ----------
    document.addEventListener("keydown", function (e) {
        if (!S || e.metaKey || e.ctrlKey || e.altKey) return;
        var t = e.target;
        if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
        var k = e.key;
        var inBoard = boardEl.contains(t) || t === document.body;
        if (/^[1-9]$/.test(k)) { input(+k); e.preventDefault(); return; }
        if (k === "Backspace" || k === "Delete" || k === "0") { erase(); e.preventDefault(); return; }
        if (k === "n" || k === "N") { notesMode = !notesMode; render(); return; }
        if (k === "z" || k === "Z") { undo(); return; }
        if (k === "h" || k === "H") { hint(); return; }
        if (!inBoard) return;
        var c = selected < 0 ? 0 : selected;
        var r = ROW[c], col = COL[c];
        if (k === "ArrowUp") r = (r + 8) % 9;
        else if (k === "ArrowDown") r = (r + 1) % 9;
        else if (k === "ArrowLeft") col = (col + 8) % 9;
        else if (k === "ArrowRight") col = (col + 1) % 9;
        else return;
        e.preventDefault();
        select(r * 9 + col);
    });

    // ---------- przyciski ----------
    notesBtn.addEventListener("click", function () { notesMode = !notesMode; render(); });
    undoBtn.addEventListener("click", undo);
    hintBtn.addEventListener("click", hint);
    eraseBtn.addEventListener("click", erase);
    errorsToggle.addEventListener("change", function () {
        try { localStorage.setItem("sudoku-bledy", errorsToggle.checked ? "1" : "0"); } catch (e) { /* */ }
        render();
    });
    levelBtns.forEach(function (b) {
        b.addEventListener("click", function () {
            var lvl = b.dataset.level;
            var started = S && !S.done && S.values.some(function (v, c) { return v && !S.puzzle[c]; });
            if (started && !confirm("Zacząć nową planszę? Obecna gra przepadnie i przerwie serię wygranych.")) return;
            newGame(lvl);
        });
    });
    document.getElementById("sdkStatReset").addEventListener("click", function () {
        if (!confirm("Wyzerować statystyki i rekordy Sudoku?")) return;
        try { localStorage.removeItem(KEY_STATS); localStorage.removeItem(KEY_BEST); } catch (e) { /* */ }
        if (S && !S.done) S.counted = false;
        render();
        toast("Statystyki wyzerowane");
    });
    document.getElementById("sdkAgain").addEventListener("click", function () { newGame(S.level); });

    // ---------- start ----------
    try { errorsToggle.checked = localStorage.getItem("sudoku-bledy") !== "0"; } catch (e) { /* */ }
    buildBoard();
    buildPad();
    if (restore()) {
        for (var c = 0; c < 81; c++) if (!S.puzzle[c] && S.values[c] !== S.solution[c]) { selected = c; break; }
        render();
        startTimer();
    } else {
        newGame("sredni");
    }
})();
