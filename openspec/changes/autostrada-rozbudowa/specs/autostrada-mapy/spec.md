## ADDED Requirements

### Requirement: Sieć dróg jako graf generowany z ziarna
Każda mapa SHALL budować sieć dróg jako graf węzłów i krawędzi z łukami, generowany deterministycznie z `seed` mapy. Graf MUST być spójny (z każdego węzła da się dojechać do każdego innego). MUST zawierać skrzyżowania o stopniu 3 (T/Y) oraz krawędzie zakrzywione. Ta sama mapa MUST dawać identyczny układ przy każdym wczytaniu.

#### Scenario: Ten sam układ po odświeżeniu
- **WHEN** gracz wczyta mapę „Miasto”, zapamięta położenie ronda i odświeży stronę
- **THEN** rondo i wszystkie drogi są w tych samych miejscach

#### Scenario: Brak odciętych dróg
- **WHEN** generator zbuduje graf dowolnej z map
- **THEN** przeszukanie grafu z dowolnego węzła odwiedza wszystkie węzły

#### Scenario: Nie tylko kratka
- **WHEN** gracz przejedzie mapę
- **THEN** spotyka zakręty (krawędzie niebędące odcinkiem prostym), skrzyżowania T lub Y i co najmniej jedno rondo lub drogę szybkiego ruchu

### Requirement: Charakter układu dróg zależny od mapy
Każda mapa SHALL mieć własny styl układu:
- **Leśne Mazury:** kręte drogi lokalne;
- **Miasto:** zdeformowana siatka z ukośną aleją i rondem w centrum;
- **Pustynia:** długa droga szybkiego ruchu z odgałęzieniami;
- **Zima w górach:** serpentyna z nawrotami;
- **Neonowe miasto:** gęste centrum, obwodnica i wiadukt.

Mapy MUST mieć dzielnice, które zmieniają zabudowę (centrum, przedmieścia, przemysł, tereny otwarte).

#### Scenario: Serpentyna na mapie zimowej
- **WHEN** gracz wjedzie na „Zimę w górach”
- **THEN** na mapie istnieje odcinek z co najmniej trzema kolejnymi ostrymi zakrętami w przeciwnych kierunkach

#### Scenario: Droga szybkiego ruchu
- **WHEN** gracz wjedzie na drogę typu `highway`
- **THEN** jezdnia ma co najmniej dwa pasy w każdą stronę i barierki po bokach

### Requirement: Poprawna geometria skrzyżowań
Krawędzie grafu MUST NOT przecinać się poza węzłami. Kąt między krawędziami w jednym węźle MUST wynosić co najmniej 35°. Jezdnia, skrzyżowania i ronda MUST tworzyć ciągłą powierzchnię bez szczelin i nakładających się, migoczących płatów.

#### Scenario: Przejazd przez skrzyżowanie
- **WHEN** gracz przejeżdża przez skrzyżowanie T z dowolnego kierunku
- **THEN** auto cały czas jest „na drodze” (bez spowolnienia jak w terenie) i nie widać migotania nawierzchni

### Requirement: Obiekty i zapytania oparte na grafie
Budynki, drzewa, latarnie, monety, kanistry, stacje, warsztaty, garaże, starty wyścigów i strefy driftu SHALL być rozmieszczane względem grafu. Obiekty MUST NOT stać na jezdni. Budynki MUST być obrócone frontem do najbliższej drogi i mieć kolizję zgodną z obrotem. Wykrywanie „na drodze”, powrót na drogę (`R`) i losowanie celów zleceń MUST korzystać z grafu.

#### Scenario: Powrót na drogę
- **WHEN** gracz utknie w polu i naciśnie `R`
- **THEN** auto staje na najbliższym punkcie jezdni, ustawione wzdłuż kierunku drogi

#### Scenario: Cel zlecenia przy drodze
- **WHEN** gracz weźmie zlecenie
- **THEN** cel leży przy krawędzi jezdni, a nie w budynku ani w polu

#### Scenario: Zderzenie z obróconym budynkiem
- **WHEN** gracz uderzy w narożnik budynku obróconego o 30°
- **THEN** auto odbija się od rzeczywistej ściany, a nie od niewidzialnego prostokąta osiowego

### Requirement: Ruch uliczny po grafie
Ruch uliczny SHALL jeździć po krawędziach grafu prawym pasem i płynnie podążać za łukiem. Na rondzie MUST jechać przeciwnie do ruchu wskazówek zegara. Przed ostrymi zakrętami MUST zwalniać. Na węzłach MUST wybierać kolejną krawędź bez zawracania (chyba że węzeł jest ślepy).

#### Scenario: Auto na rondzie
- **WHEN** auto z ruchu ulicznego dojeżdża do ronda
- **THEN** wjeżdża na nie, jedzie przeciwnie do ruchu wskazówek zegara i zjeżdża w wybraną krawędź

### Requirement: Minimapa z kształtem dróg
Minimapa SHALL rysować rzeczywiste kształty krawędzi (łuki, ronda, szerokość zależną od typu drogi). MUST pokazywać ikony: stacji, warsztatów, garaży (własnych i na sprzedaż odróżnialnie), startów wyścigów, stref driftu, celu zlecenia i radiowozów w pościgu.

#### Scenario: Ikony na minimapie
- **WHEN** gracz otworzy mapę z kupionym garażem
- **THEN** minimapa pokazuje łuki dróg, a ikona własnego garażu różni się od ikony garażu na sprzedaż
