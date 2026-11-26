## Context

Autostrada to jeden zwykły skrypt `js/autostrada.js` (~940 linii) na dołączonym three.js r160 (`js/vendor/three.min.js`, `window.THREE`). Działa także z `file://`, więc nie używa modułów ES. Cały świat opiera się na stałej `B = 90`:

- `onRoad(x, z)` sprawdza odległość od najbliższej wielokrotności `B`;
- jezdnie to `(N+1)·2` długich prostopadłościanów;
- ruch uliczny jedzie od węzła `[i, j]` do sąsiada w siatce;
- kolizje są pogrupowane po kluczu `floor(x/B),floor(z/B)`;
- minimapa rysuje proste linie co `B`;
- zlecenia losują punkt na jednej z linii siatki.

Auta (`carMesh`) to trzy prostopadłościany plus koła. Fizyka gracza ma jedną przyczepność boczną dla całego auta. Zapis `autostrada-postep` ma `v: 2`.

Ograniczenia: strona statyczna na GitHub Pages, bez bundlera i bez nowych zależności. Ma działać na telefonie (przyciski sterowania) i z `prefers-reduced-motion`. Wygląd paneli i HUD musi trzymać się tokenów systemu wizualnego.

## Goals / Non-Goals

**Goals:**
- Zastąpić kratkę grafem dróg, z którego korzysta wszystko: jezdnia, kolizje, ruch, AI, minimapa, zlecenia.
- Dać autom charakter wizualny i fizykę, w której da się kontrolować drift.
- Dodać pętle rozgrywki: tuning i lakier, wyścigi, drift, nielegalne zlecenia z policją, garaże.
- Podzielić kod tak, żeby każdą z tych części dało się czytać i zmieniać osobno.
- Przenieść postęp graczy (monety, auta, mapy) bez straty.

**Non-Goals:**
- Prawdziwe różnice wysokości terenu i fizyka 3D (mosty i wiadukty są wizualne, świat zostaje płaski).
- Dźwięk silnika i muzyka (osobna zmiana).
- Tryb wieloosobowy, rankingi online, konta.
- Uszkodzenia wizualne karoserii (deformacje).
- Edytor map.

## Decisions

### 1. Podział kodu: zwykłe skrypty we wspólnym zasięgu globalnym
Pliki `js/autostrada/{rdzen,drogi,auta,swiat,fizyka,ruch,zlecenia,drift,wyscigi,policja,garaze,warsztat,hud,ui,petla}.js` są wczytywane w `autostrada.html` w stałej kolejności z `defer` i jednym parametrem `?v=`. Deklaracje `const`/`let`/`function` najwyższego poziomu w klasycznych skryptach trafiają do wspólnego globalnego środowiska leksykalnego, więc pliki widzą nawzajem swój stan (`S`, `P`, `world`, `keys`) bez ręcznego eksportu. Pozostałe skrypty strony (`consent.js`, `theme.js`) są zamknięte w IIFE, więc nazwy się nie zderzają. Do testów i debugowania wystawiony jest tylko `window.AS` z referencjami do grafu i stanu.
*Alternatywa:* jawna przestrzeń `window.AS.*` w każdym odwołaniu. Odrzucone po podziale, bo wymagałaby przepisania każdego odwołania bez zysku dla gracza. *Alternatywa:* moduły ES — przestałyby działać z `file://`. *Alternatywa:* jeden plik — szacunkowo 4–5 tys. linii.

### 2. Graf dróg generowany z ziarna mapy
Graf ma węzły `{id, x, z, kind: "cross"|"round"|"end"}` i krawędzie `{a, b, pts[], width, kind: "street"|"avenue"|"highway"|"lane", lanes}`. Generator przechodzi przez etapy:

1. **Szkielet.** Rozrzucona siatka węzłów (jitter ±30% odstępu) albo, dla map otwartych, losowe punkty z odstępem minimalnym (Poisson-disc).
2. **Łączność.** Minimalne drzewo rozpinające plus część dodatkowych krawędzi (pętle). Dzięki temu nie ma wysp, a skrzyżowania wychodzą T i Y zamiast samych X.
3. **Kształt krawędzi.** Krzywe Béziera z losowym odchyleniem punktu kontrolnego, próbkowane co ~4 m do `pts`.
4. **Elementy specjalne per mapa:**
   - `forest`: kręte drogi powiatowe;
   - `city`: zdeformowana siatka z ukośną aleją i rondem w centrum;
   - `desert`: długa droga szybkiego ruchu z rzadkimi odgałęzieniami;
   - `winter`: serpentyna z ciasnymi nawrotami;
   - `neon`: gęste centrum, obwodnica i wiadukt.
5. **Dzielnice.** Pole Voronoi z kilku losowych środków, liczone ręcznie, bo punktów jest mało. Dzielnica decyduje, co stoi na działkach.

Rondo to węzeł zamieniony na okrąg z krawędziami podpiętymi stycznie.
*Alternatywa:* L-system lub tensor field (jak w generatorach miast). Odrzucone jako zbyt złożone jak na korzyść w grze tej skali. *Alternatywa:* ręcznie rysowane mapy w JSON. Odrzucone na start, ale format grafu to umożliwia później.

### 3. Zapytania przestrzenne przez siatkę haszującą
Odcinki `pts` każdej krawędzi trafiają do siatki o komórce 24 m. Na niej oparte są:

- `roadQuery(x, z)` → `{edge, t, dist, width}`;
- `onRoad` (`dist < width/2`);
- `toRoad` (najbliższy punkt);
- spawn ruchu i policji.

Kolizje przechodzą na tę samą siatkę (klucz komórki zamiast `B`). Koszt to jedno zapytanie o 1–9 komórek na klatkę, podobnie jak dziś.

### 4. Geometria dróg łączona w kilka buforów
Każda krawędź zamienia się w taśmę (lewa/prawa krawędź z normalnych polilinii). Skrzyżowania to wielokąty z punktów styku, ronda to pierścień. Wszystko trafia do jednego `BufferGeometry` na materiał (jezdnia, pobocze/chodnik, linie). Linie środkowe to taśmy z teksturą przerywaną (UV wzdłuż długości łuku), a nie instancje kresek. Krawężniki i barierki na drogach szybkiego ruchu są instancjonowane wzdłuż `pts`.

### 5. Rozmieszczenie obiektów wzdłuż krawędzi
Działki są generowane po obu stronach krawędzi w odstępach zależnych od dzielnicy, z odsunięciem od jezdni. Działka jest odrzucana, gdy `roadQuery` daje mniejszą odległość niż margines albo gdy nachodzi na istniejącą. Budynki obracają się frontem do drogi (instancje z rotacją). Kolizje budynków zmieniają się z AABB na OBB (prostokąt obrócony), żeby obrócone budynki miały poprawne zderzenia. Stacje, warsztaty, garaże, starty wyścigów i strefy driftu dostają zarezerwowane działki, zanim zostanie rozłożona reszta.

### 6. Ruch uliczny, rywale i policja jadą po grafie
Wspólny „kierowca po grafie” trzyma krawędź, parametr długości łuku, kierunek i pas (przesunięcie po normalnej). Na węźle wybiera następną krawędź: losowo dla ruchu, z trasy dla rywali, z A* do węzła gracza dla policji (przeliczane co 1 s). Prędkość jest ograniczona krzywizną łuku przed autem. Gdy policja jest bliżej niż 40 m i widzi gracza, przechodzi na sterowanie bezpośrednie (pościg), z tą samą fizyką co gracz w uproszczonej wersji.
Ruch, rywale i policja są aktualizowani w pełni tylko w promieniu ~350 m od gracza. Dalej poruszają się tylko po grafie, bez fizyki.

### 7. Modele aut z profilu bocznego
Każde auto ma w danych:

- profil boczny jako listę punktów 2D: dolna linia, maska, szyba, dach, tył;
- profil szyb;
- rozstaw osi, promień koła i typ felgi;
- punkty montażu (`spoiler`, `splitter`, `neon`, `exhaust`).

Karoseria to `ExtrudeGeometry` z profilu (głębokość = szerokość auta, fazka dla zaokrąglenia boków). Nadkola są wycinane jako otwory w kształcie. Szyby to osobna, nieco węższa bryła. Felga to `LatheGeometry` z ramionami jako instancje.

Lakier to `MeshPhysicalMaterial` z `clearcoat`. Wykończenia:

| Wykończenie | clearcoat | metalness | roughness |
| --- | --- | --- | --- |
| połysk | 1 | 0.1 | 0.3 |
| metalik | 1 | 0.8 | 0.35 |
| mat | 0 | 0.2 | 0.85 |

Na mapach nocnych dochodzi prosta mapa otoczenia z `PMREMGenerator` (gradient nieba), żeby lakier miał odbicie. Modele są budowane raz na auto i lakier i cachowane. Ruch uliczny używa 4 prostszych sylwetek cywilnych z tej samej funkcji.
*Alternatywa:* modele glTF. Odrzucone: wymaga ładowarki spoza paczki, plików binarnych i licencji na modele.

### 8. Fizyka dwóch osi
Model rowerowy:

1. Prędkość boczna na osi przedniej i tylnej wynika z prędkości kątowej `yawRate` i rozstawu osi.
2. Siła boczna każdej osi to `clamp(-Cα · kąt poślizgu, ±μ·obciążenie)`.
3. Napęd (`drive: "fwd"|"rwd"|"awd"`) decyduje, na którą oś idzie siła gazu.
4. Ręczny obniża μ tylnej osi.
5. Transfer obciążenia przy hamowaniu i gazie przesuwa μ między osiami, co daje „wejście” w drift gazem w autach RWD.

Krok fizyki jest stały (1/120 s, podkroki w pętli), żeby zachowanie nie zależało od FPS.

Obecne auta dostają parametry dobrane tak, żeby jeździły jak teraz (FWD, wysoka μ tyłu). Auta driftowe mają RWD, niską μ tyłu i wyższy dopuszczalny kąt skrętu kół. Na telefonie dochodzi przycisk ręcznego.

### 9. Tuning jako modyfikatory parametrów
Tabela `PARTS` opisuje kategorie: silnik, turbo, skrzynia, zawieszenie, opony, hamulce, wzmocnienie. Każda ma 3 poziomy z ceną i modyfikatorami, np. `{accel:+12%, vmax:+8%}`, a opony driftowe `{rearGrip:-25%, frontGrip:+5%}`. Części wizualne to spojler, felgi, obniżenie i neon.

`effSpec(carId)` składa bazę, tuning i stan uszkodzeń, a fizyka i HUD czytają tylko z tego. Ceny skalują się z ceną auta, żeby tuning Malucha nie kosztował tyle co Elektryka. Zapis trzyma:

- `S.tune[carId] = {engine: 0..3, …}`;
- `S.look[carId] = {color, finish, accent, rims, spoiler, low, neon}`.

### 10. Widok warsztatu i animacje
Warsztat to stan pętli `workshop` (obok `ready|run|pause`). Wejście w ten stan:

- zatrzymuje fizykę;
- buduje mały, osobny `THREE.Scene` z wnętrzem: podłoga, podnośnik, lampy;
- ustawia w nim kopię modelu gracza.

Kamera krąży wokół auta, a przeciąganie ją obraca. Panel boczny pokazuje kategorie, poziomy, cenę i paski parametrów przed/po.

Animacje działają na prostym silniku tweenów (`AS.anim`: easing i krytycznie tłumiona sprężyna, kolejka kroków):

- podnośnik unosi auto;
- część dolatuje z boku do punktu montażu;
- pojawia się błysk i iskry (pula sprite'ów);
- auto opada ze sprężystym osiadaniem;
- paski parametrów animują się do nowej wartości.

Zmiana lakieru płynnie przechodzi kolorem od tyłu do przodu (uniform w shaderze przez `onBeforeCompile` albo interpolacja koloru materiału). Przy `prefers-reduced-motion` każdy krok ma czas 0, a zmiany są natychmiastowe.
*Alternatywa:* warsztat jako modal HTML ze statycznym obrazkiem. Odrzucone, bo animacje montażu są wprost w wymaganiach.

### 11. Wyścigi
Każda mapa ma 2–4 definicje wyścigu wyliczane z grafu: start na zarezerwowanej działce, trasa jako lista krawędzi.

- **Sprint:** najkrótsza ścieżka z wymuszonymi punktami pośrednimi.
- **Okrążenia:** cykl w grafie o długości 1,5–3 km.

Checkpointy stoją co ~150 m oraz na każdym ostrym zakręcie (bramka z dwóch słupów i podświetlonej linii). Odliczanie 3-2-1 blokuje gaz.

Rywale (3) to kierowcy po grafie z celem prędkości zależnym od krzywizny i współczynnikiem umiejętności. Mają lekkie wyrównywanie: zwalniają do 8%, gdy prowadzą o ponad 200 m, i przyspieszają do 5%, gdy zostają w tyle. Ruch uliczny na trasie jest na czas wyścigu przerzedzany.

Wynik to miejsce i czas. Nagroda i wpisowe zależą od wyścigu, a rekord trasy trafia do `S.records[raceId]`. Opuszczenie trasy na dłużej niż 10 s lub `R` przerywa wyścig.

### 12. Drift: punktacja, strefy, ślady
Kąt poślizgu to kąt między kierunkiem auta a wektorem prędkości. Gdy jest większy niż 12° przy prędkości powyżej 25 km/h:

- `punkty += f(kąt) · prędkość · dt · mnożnik`;
- mnożnik rośnie o 1 co 2 s ciągłego driftu (max ×5);
- 1,5 s bez driftu zalicza łańcuch;
- uderzenie powyżej progu kasuje łańcuch.

Strefy driftu to wielokąty na mapie: plac z pachołkami albo odcinek serpentyny z kolorowym oznakowaniem i ikoną na minimapie. Punkty liczą się wszędzie, ale tylko w strefie liczą się do wyzwania (czas 60–90 s, progi brąz/srebro/złoto, rekord w `S.drift[zoneId]`).

Ślady opon to bufor pierścieniowy quadów w jednym `BufferGeometry` (max ~2000, najstarsze nadpisywane). Dym to pula sprite'ów. Oba są wyłączane przy `prefers-reduced-motion` (dym) i przy niskim FPS (adaptacyjnie).

### 13. Policja i poziom poszukiwania
Stan to `heat` (liczba ciągła) i `stars = floor(heat)` w zakresie 0–5.

Źródła `heat`:
- nielegalne zlecenie: rzut przy odbiorze i co 20 s jazdy z ładunkiem, szansa podana w opisie zlecenia;
- zderzenie z radiowozem;
- jazda powyżej 140 km/h lub drift w zasięgu wzroku patrolu.

Liczba radiowozów na poziom gwiazdek:

| Gwiazdki | 0 | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- | --- |
| Pościg | 0 | 1 | 2 | 3 | 4 | 6 |
| Patrole | 2 | — | — | — | — | — |

Od 4 gwiazdek policja stawia blokady na krawędziach przed graczem (2 radiowozy w poprzek i kolczatka, która spowalnia i uszkadza). Radiowozy spawnują się poza kadrem, 180–260 m od gracza, na grafie.

Widoczność: odległość mniejsza niż zasięg (rośnie z poziomem) i brak przeszkody na odcinku (próbkowanie siatki kolizji co 6 m). Gdy żaden radiowóz nie widzi gracza przez `5 + 3·stars` s, gwiazdki migają przez 3 s i gasną do 0. Zobaczenie gracza w tym czasie przerywa ucieczkę.

Złapanie: radiowóz bliżej niż 6 m, a gracz wolniej niż 5 km/h przez 3 s (pasek w HUD). Skutki:
- mandat `= 40 · stars²` monet, ale nie więcej niż posiadane;
- utrata ładunku i zlecenia;
- `heat = 0`;
- radiowozy odjeżdżają.

Kryjówki: wjazd do własnego garażu przy braku widoczności zeruje `heat`. Lakierowanie w warsztacie zdejmuje 2 gwiazdki, ale tylko gdy nikt nie widzi gracza przy wjeździe.

### 14. Garaże
Każda mapa ma 3–5 zarezerwowanych działek z garażem na sprzedaż (cena zależy od dzielnicy). Własny garaż daje:

- **Szybki start:** wybór miejsca startu na mapie w menu.
- **Kryjówkę:** wjazd do garażu przy braku widoczności zeruje `heat`.
- **Serwis:** po pozostawieniu auta na co najmniej 2 min gry w garażu tankowanie i naprawa są darmowe.
- **Miejsca:** każdy garaż daje 2 miejsca na auta, a bazowo są 3 miejsca.

Zakup auta ponad limit jest zablokowany z podpowiedzią „kup garaż”. Auta posiadane przed migracją zostają, nawet ponad limit.

### 15. Zapis v3 i migracja
`migrate(S)`:

- `v: 2 → 3`: zachowuje `coins`, `km`, `jobs`, `cars`, `maps`, `car`, `map` i `carState`;
- dodaje `tune`, `look` (kolor z `CARS[].color`), `garages`, `records`, `drift`, `heat: 0`, `stats`;
- czyści `pos`, bo stare współrzędne mogą leżeć w budynku.

Zapis jest debounce'owany jak dziś. Wartości spoza zakresu (np. poziom części > 3) są przycinane przy wczytaniu.

## Risks / Trade-offs

- [Generator grafu tworzy brzydkie lub niegrywalne układy: krawędzie przecinające się poza węzłem, zbyt ostre kąty] → Walidacja po generowaniu: wykrywanie przecięć odcinków (wstawienie węzła albo usunięcie krawędzi), minimalny kąt między krawędziami w węźle 35°, minimalny promień łuku zależny od typu drogi. Ziarna map są stałe, więc każdą mapę da się raz przejrzeć ręcznie i w razie potrzeby zmienić ziarno.
- [Spadek wydajności na słabszych urządzeniach: więcej geometrii, AI, cienie] → Drogi w kilku buforach, budynki w instancjach, AI z pełną logiką tylko w promieniu, adaptacyjne wyłączanie dymu i śladów, cień tylko z auta gracza i budynków.
- [Nowa fizyka zmienia odczucie jazdy dotychczasowych aut] → Parametry starych aut są dobierane tak, by FWD i wysoka μ tyłu jeździły jak dziś. Drift jest domeną aut RWD i opon driftowych.
- [Policja frustruje graczy, którzy chcą tylko jeździć] → Policja ściga tylko przy `heat > 0`, a ruszają ją wyłącznie działania gracza. Legalne zlecenia i swobodna jazda bez przekraczania 140 km/h przy patrolu nigdy nie podnoszą poziomu.
- [Rozbicie na wiele plików psuje kolejność wczytywania lub cache] → Jeden wspólny parametr wersji `?v=` dla wszystkich skryptów gry i kolejność zapisana w jednym miejscu w HTML.
- [Duży zakres w jednej zmianie] → Zadania są pogrupowane w etapy, które działają osobno: graf dróg → auta i fizyka → warsztat → drift → wyścigi → policja → garaże. Każdy etap kończy się grywalną wersją.
- [Reset pozycji po migracji zaskoczy gracza] → Jednorazowy komunikat po wczytaniu zapisu v2: „Mapy zostały przebudowane — zaczynasz przy stacji”.

## Migration Plan

1. Wdrożenie etapami na gałęzi. Każdy etap scalany do `main` dopiero po przejściu ręcznego scenariusza: start, jazda, tankowanie, zakup, odświeżenie strony.
2. Migracja zapisu działa przy pierwszym wczytaniu nowej wersji. Przed nią kopia surowego zapisu trafia do `autostrada-postep-v2-kopia`.
3. Wycofanie: przywrócenie poprzedniego `js/autostrada.js` i `autostrada.html` z gita. Stara wersja odczyta kopię, bo starsza gra wymaga `v: 2`. Instrukcja przywrócenia kopii zapisu jest w README.

## Open Questions

- Czy mosty i wiadukty mają być tylko wizualne (płaska fizyka, jak zakłada ten projekt), czy potrzebna jest prawdziwa wysokość? Druga opcja wymaga osobnej zmiany fizyki i kolizji.
- Jakie wpisowe za wyścigi: stałe czy procent nagrody? Na start: 10% nagrody za 1. miejsce.
- Czy złapanie przez policję ma także kosztować uszkodzenia auta albo blokadę auta na czas (odholowanie)? Na start: tylko mandat i utrata ładunku.
- Ile aut driftowych: dwa (budżetowe i topowe) czy trzy? Na start: dwa.
