## MODIFIED Requirements

### Requirement: Gry w nowym systemie bez zmiany logiki
`kliker.html` i `autostrada.html` SHALL używać tokenów nowego systemu dla ramy, kafli, przycisków-pigułek i sklepu. HUD Autostrady MUST być ciemnym materiałem nad sceną 3D (półprzezroczyste tło z rozmyciem, pełne tło przy `prefers-reduced-transparency`) z liczbami w cyfrach tabelarycznych. Nowe elementy HUD i paneli Autostrady (gwiazdki poszukiwania, punkty driftu, pozycja w wyścigu, panele Warsztat, Wyścigi i Garaże, widok warsztatu) MUST korzystać z tych samych tokenów i komponentów. Pliki `js/script2.js` i `js/scena3d.js` MUST NOT zmieniać logiki. Logika Autostrady (`js/autostrada.js` i pliki w `js/autostrada/`) MAY się zmieniać w ramach jej własnych specyfikacji (`autostrada-*`). Klasy i `id`, których szukają skrypty, MUST zostać zachowane albo zmienione razem ze skryptem.

#### Scenario: Gra działa po redesignie
- **WHEN** gracz uruchomi Autostradę, przejedzie do stacji, zatankuje i kupi auto w garażu
- **THEN** wszystko działa, a `sloplint --kept` nie zgłasza brakujących selektorów

#### Scenario: Komunikat HUD bez JS
- **WHEN** strona gry jest wczytana bez wykonania skryptów
- **THEN** żaden element treści nie jest ukryty przez `opacity: 0` czekające na skrypt

#### Scenario: Paski stanu przez tokeny
- **WHEN** paliwo spada poniżej progu
- **THEN** pasek zmienia kolor na `--color-warn` zadeklarowany w `tokens.css`, a nie na literał koloru

#### Scenario: Nowe elementy HUD w tokenach
- **WHEN** gracz ma 2 gwiazdki poszukiwania i driftuje
- **THEN** gwiazdki i licznik driftu używają kolorów i krojów z tokenów systemu, a nie literałów w `css/style.css`
