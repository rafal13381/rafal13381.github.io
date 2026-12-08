# rafal13381.github.io

Strona-portfolio programisty full stack: CV, sześć gier przeglądarkowych oraz katalog i generator stylów interfejsu.

**Na żywo:** [rafal13381.github.io](https://rafal13381.github.io)

Czysty HTML, CSS i JavaScript — bez frameworków, bundlera i kroku budowania. Strona jest hostowana na GitHub Pages.

## Strony

| Adres | Zawartość |
|---|---|
| `index.html` | CV: o mnie, doświadczenie, edukacja, technologie, aktualny projekt |
| `gry.html` | Gry — podstrona z kafelkami wszystkich gier (w menu jedna zakładka „Gry” zamiast osobnych linków) |
| `kliker.html` | Kliker — gra przeglądarkowa w JavaScript |
| `autostrada.html` | Autostrada — otwarty świat 3D (three.js): 5 map z siecią dróg generowaną z ziarna (zakręty, ronda, mosty, droga szybkiego ruchu, serpentyna), 7 aut (w tym 2 do driftu), warsztat z tuningiem i lakiernią, wyścigi z rywalami, strefy driftu, szemrane zlecenia z pościgami policji, garaże, zapis postępu |
| `sudoku.html` | Sudoku — plansze generowane w przeglądarce z jednym rozwiązaniem, 4 poziomy, notatki, cofanie, podpowiedzi, rekordy czasu, statystyki i zapis gry |
| `pasjans.html` | Pasjans (Klondike) — minimalistyczna czarno-biała talia (piki i trefle wypełnione, kiery i kara obrysem), przeciąganie 1:1, dotknięcie wykonuje najlepszy ruch, dobieranie po 1 lub 3, cofanie, podpowiedź, dokończenie, statystyki i zapis |
| `waz.html` | Wąż — płynny ruch z interpolacją między krokami, trzy prędkości, tryb przechodzenia przez ściany, sterowanie klawiaturą, gestem i przyciskami, statystyki |
| `memory.html` | Memory — czarno-białe karty z 18 figurami (wypełnione i obrysowane), 4 rozmiary planszy, czas, ruchy, rekordy |
| `style.html` | Style — trzy widoki przełączane adresem: `#katalog`, `#generator`, `#wizytowki` |
| `prywatnosc.html` | Polityka prywatności i ustawienia zgody |
| `style/podglad.html` | Pełny podgląd jednego stylu (`?s=<id>` lub `?g=<kod z generatora>`) |
| `style/wizytowka.html` | Wizytówka na pełnym ekranie (`?t=<branża>&s=<styl>`) |
| `style/stylownik.html`, `style/stylownik-pro.html` | Interaktywne stylowniki podstawowych stylów |

## Struktura

```
├── index.html, gry.html, kliker.html, autostrada.html, sudoku.html, pasjans.html, waz.html, memory.html, style.html, prywatnosc.html
├── css/
│   ├── tokens.css             # tokeny wyglądu w duchu Apple: kolory (jasny, ciemny, pas nocny), kroje, skala, promienie
│   ├── base.css               # reguły bazowe (focus, overflow, ograniczony ruch); omijają podglądy .pk i .wz
│   ├── fonts.css              # @font-face Albert Sans (fallback poza urządzeniami Apple, gdzie działa systemowy SF Pro)
│   ├── style.css              # komponenty strony: nawigacja, stopka, CV, katalog, gry
│   ├── probka.css             # przykładowy interfejs z 21 widżetami (.pk)
│   ├── wizytowki.css          # komponenty stron-wizytówek (.wz) — trafiają też do eksportu
│   └── wizytowki-ramka.css    # ramka podglądu i pasek sterowania wizytówki
├── fonts/                     # Albert Sans (woff2, licencja OFL)
├── img/prace/                 # zrzuty prac na stronie CV (odświeżyć po zmianach w grach lub katalogu)
├── js/
│   ├── consent.js             # baner prywatności, zgoda na Google Fonts
│   ├── theme.js               # przełącznik motywu: system / jasny / ciemny; linia pod paskiem nawigacji po przewinięciu
│   ├── galeria.js             # galeria zrzutów na CV: przeciąganie 1:1, rzut pędu, sprężyna, opór na krańcach
│   ├── script.js              # zegar na stronie głównej
│   ├── script2.js             # logika gry Kliker
│   ├── sudoku.js              # Sudoku: generator i solver na maskach bitowych, plansza, notatki, statystyki, zapis
│   ├── waz.js                 # Wąż: pętla z interpolacją, kolejka skrętów, canvas w kolorach motywu, statystyki
│   ├── memory.js              # Memory: figury SVG, plansze, odwracanie kart, statystyki
│   ├── pasjans.js             # Pasjans: reguły Klondike, układ stołu, przeciąganie, podpowiedź, statystyki, zapis
│   ├── autostrada/            # gra Autostrada: zwykłe skrypty we wspólnym zasięgu, wczytywane w tej kolejności:
│   │   ├── rdzen.js           #   dane aut, map i części, zapis v3 z migracją, animacje (Anim), renderer
│   │   ├── drogi.js           #   graf dróg z ziarna, pasy i łączniki, zapytania przestrzenne, geometria jezdni
│   │   ├── auta.js            #   modele aut z profilu bocznego, felgi, spojlery, neony, mapa otoczenia
│   │   ├── swiat.js           #   kolizje, dzielnice, działki, budynki, stacje, warsztaty, garaże, strefy driftu
│   │   ├── fizyka.js          #   model rowerowy z przyczepnością osi, stały krok 1/120 s, kolizje
│   │   ├── ruch.js            #   kierowca po grafie i ruch uliczny
│   │   ├── zlecenia.js        #   monety, kanistry, zlecenia legalne i szemrane, nawigacja
│   │   ├── drift.js           #   punkty driftu, ślady opon, dym, wyzwania w strefach
│   │   ├── wyscigi.js         #   trasy, bramki, rywale, wynik i rekordy
│   │   ├── policja.js         #   poziom poszukiwania, pościg, blokady, ucieczka, złapanie
│   │   ├── garaze.js          #   zakup, miejsca na auta, serwis, kryjówka, miejsce startu
│   │   ├── warsztat.js        #   scena warsztatu, tuning, animacje montażu, lakiernia
│   │   ├── hud.js             #   HUD, podpowiedzi, minimapa, kamera
│   │   ├── ui.js              #   sterowanie i panele strony
│   │   ├── petla.js           #   pętla gry i start
│   │   └── cheaty.js          #   kody w konsoli przeglądarki (cheat.pomoc())
│   ├── vendor/three.min.js    # three.js r160 (MIT) jako zwykły skrypt (window.THREE), bez CDN
│   ├── script3.js             # strona Style: widoki, katalog, filtry, wyszukiwarka
│   ├── tokens.js              # silnik stylów: kolory, kontrast WCAG, eksport CSS i .md
│   ├── styles.js              # 20 stylów bazowych (generowany — nie edytuj ręcznie)
│   ├── kolekcja.js            # 100 stylów rozszerzonych + 10 stylów 3D jako „ziarna”
│   ├── probka.js              # renderowanie przykładowego interfejsu i widżetów
│   ├── generator.js           # generator stylów (także 3D) i tryb deweloperski
│   ├── scena3d.js             # obiekt 3D (three.js) w banerze i eksport sceny scena-3d.js
│   ├── ui.js                  # wspólne pomocniki: schowek, komunikaty, paleta
│   ├── podglad.js             # strona pełnego podglądu stylu
│   ├── wizytowki.js           # 16 szablonów wizytówek, renderowanie i eksport plików
│   ├── wizytowki-widok.js     # zakładka Wizytówki: wybór branży, stylu, ekranu
│   └── wizytowka.js           # wizytówka na pełnym ekranie
└── style/
    ├── *.html                 # podstrony katalogu stylów
    ├── md/                    # specyfikacje 20 stylów bazowych w Markdown
    └── generuj.py             # buduje js/styles.js z plików style/md/*.md
```

## Jak to działa

- **Tokeny stylu.** Każdy styl to zestaw zmiennych CSS (`--bg`, `--surface`, `--text`, `--accent`, `--radius`, `--font-display` …) dla trybu jasnego i ciemnego. Komponenty używają wyłącznie tokenów, więc ten sam podgląd lub wizytówka wygląda inaczej w każdym stylu.
- **Ziarna.** Style rozszerzone (`kolekcja.js`) i z generatora zapisane są jako kilka kolorów i cech (materiał, kształt, krój, tło). `tokens.js` rozwija je w pełny zestaw tokenów i automatycznie koryguje kolory do progów kontrastu WCAG 2.2.
- **Style 3D.** Materiały *Glina 3D*, *Bryła 3D* i *Faza 3D*, tła *Kule 3D* i *Sześciany 3D* oraz tokeny głębi `--tilt` / `--lift` (karty przechylają się za kursorem). Styl może mieć obiekt three.js w banerze — generator pozwala go wybrać lub wylosować („Losuj 3D”) i pobrać jako `scena-3d.js`.
- **Wizytówki 3D (tryb immersyjny).** Jedna scena three.js za całą stroną (płynna bryła, fale cząsteczek, bryły we mgle, galaktyka): kamera płynie z przewijaniem, kursor daje paralaksę, sekcje nie mają własnych teł, karty są szkłem nad sceną, a treść wyłania się z głębi. Działa też w pobranym pliku `.html`.
- **Przedmiot 3D zamiast tła.** Opcja „Tło 3D → Przedmiot 3D”: 16 przedmiotów modelowanych w three.js (filiżanka, waga, aparat, błyskawica, ząb, cyrkiel, laptop, kwiat, nożyczki, klucz, sztućce, łapa, dymki, łóżko, kalkulator, młotek), każdy z własną animacją. „Przedmiot branży” dobiera go do ikony wizytówki. W nagłówku przedmiot można złapać i zakręcić — obrót 1:1 z ręką, bezwładność po puszczeniu, sprężyste przechylenie z gumką na granicy.
- **Tryb deweloperski.** Na stronie podglądu stylu, w generatorze i w zakładce Wizytówki można pobrać pliki: arkusz `.css`, opis `.md` dla asystenta AI, a dla wizytówki także gotową stronę `.html` w jednym pliku.
- **Stan w adresie.** Wybrany styl, branża i tryb zapisują się w adresie strony, więc linkiem można się podzielić.

## Uruchomienie lokalne

Strona nie wymaga instalacji. Do pełnej funkcjonalności (eksport wizytówek, który czyta arkusz CSS) uruchom prosty serwer w katalogu głównym:

```sh
python3 -m http.server 8000
# http://localhost:8000
```

Po zmianie specyfikacji w `style/md/` przebuduj style bazowe:

```sh
python3 style/generuj.py
```

Po zmianie pliku `.css` lub `.js` podbij parametr wersji w odwołaniu (`?v=…`) na stronach, które go używają — inaczej przeglądarki mogą pokazać starą wersję z pamięci podręcznej.

## Prywatność

### Autostrada: zapis postępu

Postęp gry jest w `localStorage` pod kluczem `autostrada-postep` (wersja 3). Przy pierwszym wczytaniu nowej wersji zapis v2 jest migrowany: monety, auta, mapy i stan aut zostają, a pozycje na mapach są kasowane, bo mapy mają nowe drogi. Przed migracją surowa kopia trafia pod klucz `autostrada-postep-v2-kopia`. Żeby wrócić do starej wersji gry z poprzednim postępem, w konsoli przeglądarki wykonaj:

```js
localStorage.setItem("autostrada-postep", localStorage.getItem("autostrada-postep-v2-kopia"))
```

### Autostrada: kody

W konsoli przeglądarki (F12 → Konsola) wpisz `cheat.pomoc()`, żeby zobaczyć listę: `cheat.kasa(n)`, `cheat.auto(id)`, `cheat.wszystko()`, `cheat.tuning()`, `cheat.naprawa()`, `cheat.niesmiertelnosc()`, `cheat.paliwo()`, `cheat.duch()`, `cheat.gwiazdki(n)`, `cheat.turbo(x)`, `cheat.teleport("stacja" | "warsztat" | "garaz")`. Przełączniki działają do przeładowania strony, a monety, auta i tuning trafiają do zapisu.

Strona nie używa ciasteczek, analityki ani reklam. W `localStorage` zapisuje tylko ustawienia (motyw, zgodę, wybór w generatorze) i postęp i statystyki gier (Autostrada, Sudoku, Pasjans, Wąż, Memory). Kroje pisma są hostowane razem ze stroną (`fonts/`), więc strona nie łączy się z Google Fonts. Szczegóły w [`prywatnosc.html`](https://rafal13381.github.io/prywatnosc.html).
