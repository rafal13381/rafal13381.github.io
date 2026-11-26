## ADDED Requirements

### Requirement: Starty wyścigów na mapie
Każda mapa SHALL mieć 2–4 wyścigi oznaczone flagą na mapie i minimapie. Każdy wyścig MUST mieć typ (sprint lub okrążenia), długość, wpisowe, nagrody za miejsca 1–3 i zapisany rekord gracza. Zatrzymanie na polu startu MUST pokazać te informacje i akcję „Startuj”.

#### Scenario: Informacja o wyścigu
- **WHEN** gracz zatrzyma się na polu startu
- **THEN** widzi nazwę, typ, długość, wpisowe, nagrody i swój rekord (albo „brak”)

### Requirement: Przebieg wyścigu
Po starcie gra SHALL ustawić gracza i 3 rywali na linii startu, zablokować gaz na czas odliczania 3-2-1 i wyznaczyć trasę bramkami-checkpointami. Następna bramka MUST być podświetlona, a strzałka MUST wskazywać kierunek. HUD MUST pokazywać pozycję, czas, okrążenie (dla okrążeń) i odległość do bramki. Ominięta bramka MUST NOT być zaliczona.

#### Scenario: Odliczanie
- **WHEN** gracz wystartuje wyścig i trzyma gaz podczas odliczania
- **THEN** auto stoi do „Start!”, a potem rusza

#### Scenario: Pominięta bramka
- **WHEN** gracz ominie bramkę skrótem przez pole
- **THEN** bramka nie jest zaliczona, a strzałka wskazuje ją dalej

### Requirement: Rywale AI
Rywale SHALL jechać trasą po grafie dróg i zwalniać przed zakrętami zależnie od ich krzywizny. MUST reagować na kolizje (odbicie, utrata prędkości) i nie przenikać przez gracza ani przez siebie. Ich tempo MUST lekko dopasowywać się do gracza (spowolnienie do 8% przy dużym prowadzeniu, przyspieszenie do 5% przy dużej stracie).

#### Scenario: Rywal w zakręcie
- **WHEN** rywal dojeżdża do ostrego zakrętu serpentyny
- **THEN** hamuje przed nim i pokonuje go bez wypadania z drogi

### Requirement: Wynik i nagroda wyścigu
Po przejechaniu mety przez gracza gra SHALL pokazać miejsce, czas i nagrodę. Nagroda MUST zostać dodana do monet, a lepszy czas zapisany jako rekord. Przerwanie wyścigu przez `R`, wyjazd z trasy na ponad 10 s lub rozbicie auta MUST zakończyć wyścig bez nagrody (wpisowe przepada).

#### Scenario: Nowy rekord
- **WHEN** gracz wygra wyścig z czasem lepszym od rekordu
- **THEN** dostaje nagrodę za 1. miejsce, widzi komunikat „Nowy rekord” i rekord zostaje po odświeżeniu

### Requirement: Punktacja driftu
Gra SHALL liczyć punkty driftu, gdy kąt poślizgu przekracza 12° przy prędkości powyżej 25 km/h. Punkty MUST rosnąć z kątem, prędkością i czasem. Mnożnik łańcucha MUST rosnąć co 2 s ciągłego driftu (max ×5). Łańcuch MUST być zaliczany po 1,5 s bez driftu, a kasowany przez zderzenie. HUD MUST pokazywać bieżące punkty, mnożnik i animację zaliczenia lub utraty. Zaliczone punkty driftu poza wyzwaniem MUST zamieniać się na monety w stałym przeliczniku.

#### Scenario: Zaliczony łańcuch
- **WHEN** gracz driftuje 5 s, a potem jedzie prosto
- **THEN** po 1,5 s punkty łańcucha są zaliczone z mnożnikiem co najmniej ×2 i doliczone monety

#### Scenario: Utrata łańcucha
- **WHEN** gracz w trakcie driftu uderzy w barierkę
- **THEN** punkty bieżącego łańcucha przepadają, a HUD pokazuje utratę

### Requirement: Strefy driftu
Każda mapa SHALL mieć co najmniej jedną strefę driftu: plac z pachołkami albo odcinek kręty. Strefa MUST być oznaczona na jezdni i minimapie. Wjazd do strefy MUST proponować wyzwanie (60–90 s) z progami brąz/srebro/złoto i nagrodą za najwyższy osiągnięty próg. Najlepszy wynik strefy MUST być zapisywany.

#### Scenario: Wyzwanie na złoto
- **WHEN** gracz rozpocznie wyzwanie i w czasie zdobędzie punkty powyżej progu złota
- **THEN** dostaje nagrodę za złoto, a strefa na minimapie jest oznaczona jako zdobyta na złoto

### Requirement: Ślady opon i dym
Podczas driftu i ostrego hamowania auto SHALL zostawiać ślady opon na jezdni, które z czasem znikają (stały limit liczby śladów). Spod tylnych kół MUST unosić się dym. Przy `prefers-reduced-motion` dym MUST być wyłączony. Przy spadku FPS poniżej 40 przez kilka sekund efekty MUST być ograniczane.

#### Scenario: Ślady po driftcie
- **WHEN** gracz wykona drift na placu
- **THEN** na asfalcie zostają łukowe ślady obu tylnych kół
