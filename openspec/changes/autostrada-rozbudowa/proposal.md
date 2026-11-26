## Why

Autostrada ma dziś świat zbudowany z jednej siatki prostych ulic co 90 m (`B = 90`), auta złożone z trzech prostopadłościanów i jedną pętlę rozgrywki: monety → zlecenie kurierskie → nowe auto lub mapa. Po kilkunastu minutach każda mapa wygląda i jeździ tak samo, a pieniądze nie mają na co się rozejść. Gra potrzebuje ciekawszych dróg, aut, które chce się oglądać, oraz kilku nowych celów: tuningu, wyścigów, driftu i ryzykownych zleceń z pościgiem policji.

## What Changes

- **Mapy z sieci dróg zamiast kratki:** każda mapa generuje graf dróg (węzły i krawędzie z łukami) z ziarna. Pojawiają się zakręty, ronda, skrzyżowania w kształcie T i Y, obwodnica/droga szybkiego ruchu z szerszą jezdnią, ślepe uliczki, mosty nad rzeką lub wąwozem i dzielnice o innym charakterze (centrum, przedmieścia, przemysł, tereny otwarte). Budynki, drzewa, latarnie, monety, stacje i ruch uliczny układają się wzdłuż tego grafu. Minimapa rysuje prawdziwe kształty dróg. **BREAKING** dla zapisu: stare pozycje gracza na mapach (`S.pos`) są odrzucane, bo nie pasują do nowych dróg.
- **Auta bardziej designerskie:** nowe modele z profilu bocznego (wyciągnięta bryła z zaokrągleniami, nadkola, felgi z ramionami, lusterka, zderzaki, szyby z odbiciem, światła w kształcie pasków). Każde auto ma własną sylwetkę. Ruch uliczny korzysta z osobnych, prostszych modeli cywilnych.
- **Auta do driftu:** nowa klasa aut z tylnym napędem, niską przyczepnością tyłu i wyższym limitem kąta poślizgu (min. 2 modele), oraz fizyka rozróżniająca przyczepność osi przedniej i tylnej, żeby drift dało się kontrolować gazem i kontrą.
- **Warsztat i tuning:** budynek warsztatu na każdej mapie (wjazd jak na stację, akcja `E`). W warsztacie: silnik, turbo, skrzynia, zawieszenie, opony (w tym opony driftowe), hamulce, karoseria/wzmocnienie, plus elementy wizualne (spojler, felgi, obniżenie, neony pod autem). Każdy element ma 3 poziomy i realny wpływ na parametry.
- **Animacje tuningu:** widok warsztatu z kamerą krążącą wokół auta na podnośniku, animacja montażu części (unoszenie auta, część „wjeżdża” na miejsce, iskry/błysk, sprężyste osiadanie), animowane paski parametrów przed/po. Przy `prefers-reduced-motion` animacje są skracane do przejścia bez ruchu.
- **Zmiana koloru auta:** w warsztacie lakier z palety plus wybór wykończenia (połysk, metalik, mat) i drugi kolor (dach/pasy). Podgląd na żywo przed zapłatą.
- **Wyścigi:** punkty startu wyścigów na mapie (flaga na minimapie). Typy: sprint punkt-punkt i okrążenia po pętli. Bramki-checkpointy, odliczanie, 3 rywali sterowanych przez AI po grafie dróg, pozycja i czas w HUD, nagroda zależna od miejsca, rekord trasy zapisywany lokalnie.
- **Drift: strefy i punktacja:** specjalne strefy driftu na mapach (wydzielony plac lub serpentyna z oznaczeniem na jezdni i minimapie). Liczenie punktów za kąt, prędkość i czas poślizgu z mnożnikiem łańcucha; uderzenie kasuje łańcuch. Ślady opon na asfalcie i dym spod kół. Wyzwania driftowe z progami punktów (brąz/srebro/złoto) i nagrodą.
- **Mniej legalne zlecenia:** obok kuriera pojawiają się zlecenia „szemrane” (np. przewóz nieoznakowanej paczki, odstawienie auta) warte 2–4× więcej, z jawnie podaną szansą zainteresowania policji.
- **Poziom poszukiwania (gwiazdki 0–5):** rośnie przez nielegalne zlecenia, kolizje z radiowozami, bardzo szybką jazdę przy policji. Radiowozy patrolują mapę, przy poszukiwaniu ścigają gracza, przy wyższych poziomach jest ich więcej i stawiają blokady. Ucieczka = zniknięcie z pola widzenia na określony czas (gwiazdki migają i gasną). Złapanie = mandat zależny od poziomu i utrata ładunku. Kryjówką jest własny garaż lub warsztat lakierniczy (zmiana koloru zmniejsza poziom).
- **Kupowanie garaży:** na mapach są garaże na sprzedaż w różnych dzielnicach. Własny garaż: punkt startu (szybki powrót), miejsce schowania się przed policją, darmowa naprawa i tankowanie po czasie, limit przechowywanych aut (więcej aut = więcej garaży).
- **Rozbicie kodu gry** na kilka zwykłych skryptów (bez modułów, dalej działa z `file://`), bo jeden plik `js/autostrada.js` przekroczyłby kilka tysięcy linii.
- **Zapis postępu v3** z migracją z v2: monety, auta, mapy, stan aut przechodzą; dochodzi tuning, lakier, garaże, rekordy wyścigów i driftu.

## Capabilities

### New Capabilities
- `autostrada-mapy`: proceduralna sieć dróg (graf z łukami, ronda, drogi szybkiego ruchu, dzielnice), rozmieszczenie obiektów i ruchu wzdłuż grafu, minimapa z kształtem dróg.
- `autostrada-auta`: modele aut z charakterem, klasa aut driftowych i model przyczepności przód/tył.
- `autostrada-warsztat`: warsztat, części tuningowe z poziomami, lakier i wykończenie, animacje montażu i podglądu.
- `autostrada-wyscigi-drift`: wyścigi z checkpointami i rywalami AI, strefy driftu, punktacja poślizgu, wyzwania i rekordy.
- `autostrada-poscig`: nielegalne zlecenia, poziom poszukiwania, policja (patrole, pościg, blokady), ucieczka i złapanie.
- `autostrada-garaze`: kupowanie garaży, punkty startu, przechowywanie aut, kryjówka i serwis.

### Modified Capabilities
- `strony-podrzedne`: wymaganie „Gry w nowym systemie bez zmiany logiki” zostaje zawężone — zakaz zmian logiki przestaje dotyczyć `js/autostrada.js` (i nowych plików gry), bo ta zmiana celowo ją rozbudowuje. Dla Klikera i `js/scena3d.js` zakaz zostaje.

## Impact

- **Kod:** `js/autostrada.js` (przebudowa i podział na `js/autostrada/*.js`: świat, auta, fizyka, warsztat, wyścigi, policja, UI), `autostrada.html` (nowe panele: Warsztat, Wyścigi, Garaże, wskaźnik poszukiwania i punktów driftu w HUD, widok warsztatu), `css/style.css` (style nowych paneli i HUD w tokenach systemu).
- **Zależności:** bez nowych bibliotek; wystarcza dołączony `js/vendor/three.min.js` (ExtrudeGeometry, Shape, CatmullRomCurve3, InstancedMesh).
- **Zapis:** klucz `autostrada-postep` przechodzi na `v: 3` z migracją; pozycje na mapach są resetowane.
- **Wydajność:** więcej geometrii i AI (rywale + policja). Budżet: 60 kl./s na zintegrowanej grafice laptopa, ruch i policja liczeni w promieniu wokół gracza, drogi łączone w jeden bufor geometrii na mapę.
- **Zależność od innej zmiany:** `wyglad-w-duchu-apple` modyfikuje to samo wymaganie `strony-podrzedne`; ta zmiana zakłada, że tamta zostanie zarchiwizowana pierwsza.
- **Treść:** sekcja „Jak grać” na stronie gry i opis w `README.md` wymagają aktualizacji.
