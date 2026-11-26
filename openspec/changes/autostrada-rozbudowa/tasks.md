## 1. Podział kodu i zapis v3

- [x] 1.1 Przenieść obecny `js/autostrada.js` do `js/autostrada/` (rdzen, swiat, auta, fizyka, ruch, hud, ui, petla) we wspólnej przestrzeni `window.AS` bez zmiany zachowania. Podpiąć pliki w `autostrada.html` w stałej kolejności z jednym `?v=`.
- [x] 1.2 Sprawdzić ręcznie, że gra po podziale działa identycznie: start, jazda, monety, zlecenie, tankowanie, naprawa, zakup auta i mapy, odświeżenie.
- [x] 1.3 Dodać `migrate(S)` v2→v3:
  - kopia do `autostrada-postep-v2-kopia`;
  - nowe pola `tune`, `look`, `garages`, `records`, `drift`, `heat`, `stats`;
  - reset `pos`;
  - przycinanie wartości;
  - jednorazowy komunikat o przebudowie map.
- [x] 1.4 Dodać stały krok symulacji (1/120 s z podkrokami) w pętli gry.
- [x] 1.5 Dodać mały silnik animacji `AS.anim`: tweeny z easingiem, krytycznie tłumiona sprężyna, kolejka kroków, natychmiastowe zakończenie przy `prefers-reduced-motion`.

## 2. Graf dróg i świat

- [x] 2.1 Zaimplementować struktury grafu (węzły, krawędzie z `pts`, typy dróg) i próbkowanie krzywych Béziera co ~4 m (`drogi.js`).
- [x] 2.2 Zaimplementować generator:
  - szkielet (siatka z jitterem albo Poisson-disc);
  - drzewo rozpinające z dodatkowymi pętlami;
  - zakrzywianie krawędzi;
  - walidacja przecięć i minimalnego kąta 35°.
- [x] 2.3 Dodać elementy specjalne per mapa: rondo, ukośna aleja, droga szybkiego ruchu z dwoma pasami, serpentyna, obwodnica, wiadukt (wizualny), ślepe uliczki.
- [x] 2.4 Dodać dzielnice (Voronoi z kilku środków) i ich wpływ na zabudowę.
- [x] 2.5 Zbudować siatkę haszującą odcinków i `roadQuery`. Przepiąć na nią `onRoad`, `toRoad` (z ustawieniem kierunku wzdłuż drogi) i losowanie celów zleceń.
- [x] 2.6 Zbudować geometrię dróg: taśmy krawędzi, wielokąty skrzyżowań, pierścienie rond, linie z teksturą przerywaną, chodniki/pobocza, barierki instancjonowane. Wszystko w kilku łączonych buforach.
- [x] 2.7 Zarezerwować działki pod stacje, warsztaty, garaże, starty wyścigów i strefy driftu, a potem rozłożyć budynki (obrócone frontem do drogi), drzewa, skały, latarnie, monety i kanistry wzdłuż krawędzi.
- [x] 2.8 Przejść z kolizji AABB na OBB dla obróconych budynków i przenieść kolizje na siatkę haszującą.
- [x] 2.9 Przepisać ruch uliczny na „kierowcę po grafie”:
  - prawy pas;
  - zwalnianie wg krzywizny;
  - ronda przeciwnie do ruchu wskazówek zegara;
  - brak zawracania;
  - pełna logika tylko w promieniu ~350 m.
- [x] 2.10 Przepisać minimapę na rysowanie polilinii z szerokością wg typu drogi i dodać warstwę ikon (stacje, warsztaty, garaże, wyścigi, strefy, cel, policja).
- [x] 2.11 Przejrzeć każdą z 5 map ręcznie. Zapisać ziarna, które dają dobry układ, i potwierdzić spójność grafu testem w konsoli.

## 3. Auta i fizyka

- [x] 3.1 Zdefiniować w danych aut profil boczny, profil szyb, rozstaw osi, felgi, napęd, przyczepność przód/tył i punkty montażu części.
- [x] 3.2 Napisać budowę modelu z profilu:
  - `ExtrudeGeometry` z fazką;
  - nadkola, szyby, zderzaki, lusterka i światła;
  - felgi z `LatheGeometry`;
  - cache modeli.
- [x] 3.3 Dodać materiał lakieru `MeshPhysicalMaterial` z wykończeniami (połysk, metalik, mat), drugim kolorem (dach/pasy) i mapą otoczenia z `PMREMGenerator`.
- [x] 3.4 Zaprojektować nowe sylwetki pięciu obecnych aut oraz dwóch aut driftowych RWD (budżetowe i topowe) z cenami i opisami.
- [x] 3.5 Dodać 4 proste modele cywilne dla ruchu ulicznego i model radiowozu z belką świateł.
- [x] 3.6 Zaimplementować fizykę dwóch osi: kąty poślizgu, siły boczne z limitem μ·obciążenie, napęd fwd/rwd/awd, transfer obciążenia, ręczny obniżający μ tyłu.
- [x] 3.7 Dostroić parametry starych aut, żeby jeździły stabilnie jak dziś, a aut driftowych tak, żeby drift dało się utrzymać gazem i kontrą. Sprawdzić scenariusz porównania 30 i 120 kl./s.
- [x] 3.8 Dodać przycisk „Ręczny” w sterowaniu dotykowym.

## 4. Warsztat, tuning i lakier

- [x] 4.1 Zdefiniować tabelę `PARTS`: 7 kategorii osiągów i 4 wizualne, poziomy 0–3, ceny skalowane klasą auta, modyfikatory. Napisać `effSpec(carId)`, z którego korzystają fizyka i HUD.
- [x] 4.2 Postawić budynek warsztatu na każdej mapie z placem, podpowiedzią `E` i ikoną na minimapie.
- [x] 4.3 Dodać stan pętli `workshop`:
  - osobna scena wnętrza (podłoga, podnośnik, lampy);
  - kopia auta;
  - kamera krążąca i obracana przeciąganiem;
  - wstrzymanie jazdy, ruchu wokół gracza i czasu zlecenia.
- [x] 4.4 Zbudować panel warsztatu w HTML/CSS (tokeny systemu): kategorie, poziomy, ceny, brakująca kwota, paski parametrów przed/po z zaznaczonym przyrostem.
- [x] 4.5 Zaimplementować animację montażu:
  - podnośnik unosi auto;
  - część dolatuje do punktu montażu;
  - iskry z puli sprite'ów i błysk;
  - sprężyste osiadanie;
  - animacja pasków.
  Dodać pominięcie kliknięciem i tryb ograniczonego ruchu.
- [x] 4.6 Dodać widoczne części wizualne na modelu: spojler (3 kształty), felgi (3 wzory), obniżenie, neon pod autem (światło i poświata).
- [x] 4.7 Dodać lakiernię:
  - paleta 16 kolorów i próbnik;
  - wykończenie i drugi kolor;
  - podgląd na żywo i cofnięcie po rezygnacji;
  - opłata;
  - animacja fali koloru po karoserii.
- [x] 4.8 Zapis tuningu i wyglądu per auto. Model gracza i podgląd w garażu odtwarzają je po odświeżeniu.

## 5. Drift

- [x] 5.1 Liczyć kąt poślizgu i punkty driftu z mnożnikiem łańcucha. Zaliczać łańcuch po 1,5 s bez driftu, kasować go przy zderzeniu. Przeliczać punkty na monety poza wyzwaniem.
- [x] 5.2 Dodać licznik driftu w HUD: punkty, mnożnik, animacja zaliczenia i utraty (tokeny systemu, ograniczony ruch).
- [x] 5.3 Dodać ślady opon (bufor pierścieniowy quadów) i dym spod kół (pula sprite'ów). Wyłączać dym przy `prefers-reduced-motion` i ograniczać efekty przy niskim FPS.
- [x] 5.4 Dodać strefy driftu na każdej mapie: plac z pachołkami lub kręty odcinek, oznaczenie na jezdni i minimapie.
- [x] 5.5 Dodać wyzwanie strefy: start przy wjeździe, czas 60–90 s, progi brąz/srebro/złoto, nagroda, zapis najlepszego wyniku i oznaczenie zdobytego progu.

## 6. Wyścigi

- [x] 6.1 Wyliczać definicje wyścigów z grafu: sprint (najkrótsza ścieżka przez punkty pośrednie) i okrążenia (cykl 1,5–3 km). Dla każdej mapy 2–4 wyścigi ze startem, długością, wpisowym i nagrodami.
- [x] 6.2 Postawić pola startu z flagą, podpowiedź z informacjami o wyścigu i rekordem oraz panel „Wyścigi” na stronie.
- [x] 6.3 Zaimplementować przebieg wyścigu:
  - ustawienie na starcie;
  - odliczanie z blokadą gazu;
  - bramki z podświetleniem następnej i strzałką;
  - zaliczanie tylko przejazdem przez bramkę;
  - przerzedzenie ruchu na trasie.
- [x] 6.4 Zaimplementować 3 rywali AI na „kierowcy po grafie”: hamowanie wg krzywizny, kolizje z graczem i sobą nawzajem, lekkie wyrównywanie tempa.
- [x] 6.5 Dodać HUD wyścigu (pozycja, czas, okrążenie, odległość do bramki) i ekran wyniku z nagrodą, rekordem i komunikatem „Nowy rekord”.
- [x] 6.6 Obsłużyć przerwanie wyścigu: `R`, ponad 10 s poza trasą, rozbite auto. Wpisowe przepada.

## 7. Nielegalne zlecenia i policja

- [x] 7.1 Rozbudować panel zleceń o kurs szemrany: 2–4× nagroda, jawny poziom ryzyka, potwierdzenie przyjęcia, kilka typów (paczka, odstawienie auta, kurs na czas).
- [x] 7.2 Dodać stan `heat`/gwiazdki 0–5 z losowaniem przy odbiorze i co 20 s jazdy z ładunkiem oraz pozostałymi źródłami (staranowanie radiowozu, prędkość ponad 140 km/h lub drift przy patrolu).
- [x] 7.3 Dodać gwiazdki w HUD (puste/pełne, miganie podczas ucieczki) i komunikaty o zmianie poziomu.
- [x] 7.4 Dodać patrole przy 0 gwiazdek jako część ruchu ulicznego, wykrywanie wzroku (zasięg zależny od poziomu, próbkowanie przeszkód co 6 m).
- [x] 7.5 Zaimplementować pościg:
  - spawn poza kadrem 180–260 m od gracza;
  - A* po grafie co 1 s;
  - sterowanie bezpośrednie poniżej 40 m;
  - liczba radiowozów wg tabeli;
  - światła i syrena wizualna;
  - ikony na minimapie.
- [x] 7.6 Dodać blokady od 4 gwiazdek: radiowozy w poprzek drogi przed graczem i kolczatka spowalniająca i uszkadzająca auto.
- [x] 7.7 Zaimplementować ucieczkę: licznik braku wzroku `5 + 3 × gwiazdki` s, miganie przez 3 s, zgaszenie, odjazd radiowozów, przerwanie po zauważeniu.
- [x] 7.8 Zaimplementować złapanie: pasek zatrzymania w HUD, mandat `40 × gwiazdki²`, utrata ładunku i zlecenia, reset poziomu.
- [x] 7.9 Dodać zmniejszanie poziomu o 2 przy lakierowaniu poza wzrokiem policji. Zapisywać `heat` i wznawiać pościg dopiero po „Ruszaj”.

## 8. Garaże

- [x] 8.1 Postawić 3–5 garaży na mapę (budynek z bramą i tabliczką) z ceną zależną od dzielnicy i ikonami na minimapie (na sprzedaż / twój).
- [x] 8.2 Dodać zakup przy bramie (akcja `E`) i panel „Garaże” na stronie z listą garaży bieżącej mapy.
- [x] 8.3 Wprowadzić limit miejsc (3 + 2 za każdy garaż) z blokadą zakupu auta i podpowiedzią. Auta sprzed migracji zostają.
- [x] 8.4 Dodać wybór miejsca startu (stacja lub własny garaż) przy wczytaniu i zmianie mapy.
- [x] 8.5 Dodać wjazd do garażu: zmiana auta na miejscu, darmowe tankowanie i naprawa po co najmniej 2 min postoju, zerowanie poziomu poszukiwania tylko poza wzrokiem policji (inaczej komunikat).

## 9. Strona, wydajność i wykończenie

- [x] 9.1 Dopisać do `autostrada.html` panele Warsztat, Wyścigi i Garaże oraz elementy HUD (gwiazdki, drift, wyścig, pasek zatrzymania), z wariantem bez JS bez ukrytej treści.
- [x] 9.2 Ostylować nowe elementy w `css/style.css` wyłącznie tokenami systemu, sprawdzić jasny/ciemny motyw, `prefers-reduced-transparency` i szerokość telefonu.
- [x] 9.3 Zaktualizować sekcję „Jak grać” (drift, wyścigi, warsztat, policja, garaże, nowe klawisze) i opis w `README.md`, w tym instrukcję przywrócenia kopii zapisu v2.
- [ ] 9.4 Zmierzyć FPS na każdej mapie (cel: 60 kl./s na zintegrowanej grafice laptopa w trakcie pościgu z 6 radiowozami) i w razie potrzeby zmniejszyć promień AI, liczbę śladów lub cienie.
- [ ] 9.5 Przejść ręcznie wszystkie scenariusze ze specyfikacji `autostrada-*` i `strony-podrzedne`, w tym migrację z prawdziwego zapisu v2 i uruchomienie z `file://`.
