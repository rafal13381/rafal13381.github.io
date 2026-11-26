## ADDED Requirements

### Requirement: Garaże na sprzedaż
Każda mapa SHALL mieć 3–5 garaży na sprzedaż w różnych dzielnicach. Cena MUST zależeć od dzielnicy. Garaże MUST być widoczne na mapie (budynek z bramą i tabliczką) i na minimapie. Panel „Garaże” na stronie MUST listować garaże bieżącej mapy z ceną, dzielnicą i stanem (na sprzedaż / twój). Zakup MUST być możliwy na miejscu (akcja przy bramie) albo z panelu.

#### Scenario: Zakup garażu
- **WHEN** gracz z wystarczającą liczbą monet kupi garaż w przedmieściach
- **THEN** monety maleją o cenę, garaż zmienia oznaczenie na „twój” na mapie, minimapie i w panelu, i zostaje po odświeżeniu

### Requirement: Miejsca na auta
Gracz SHALL mieć bazowo 3 miejsca na auta, a każdy kupiony garaż MUST dawać 2 kolejne. Kupno auta przy pełnym limicie MUST być zablokowane z podpowiedzią o garażu. Auta posiadane przed wprowadzeniem limitu MUST zostać zachowane, nawet ponad limit.

#### Scenario: Pełny limit
- **WHEN** gracz bez garaży ma 3 auta i próbuje kupić czwarte
- **THEN** zakup jest zablokowany z komunikatem „Brak miejsca — kup garaż”

### Requirement: Szybki start z garażu
Po wczytaniu mapy lub zmianie mapy gracz SHALL móc wybrać start przy stacji albo przy jednym ze swoich garaży.

#### Scenario: Start przy garażu
- **WHEN** gracz z garażem w centrum zmieni mapę na tę mapę i wybierze start „Garaż — centrum”
- **THEN** auto stoi przed bramą tego garażu

### Requirement: Serwis w garażu
Wjazd do własnego garażu SHALL pozwalać zmienić auto bez wizyty w panelu. Jeśli auto stało w garażu co najmniej 2 minuty czasu gry, tankowanie i naprawa w tym garażu MUST być darmowe.

#### Scenario: Darmowa naprawa
- **WHEN** gracz zostawi uszkodzone auto w swoim garażu, pojeździ 2 minuty innym, a potem wróci po pierwsze
- **THEN** pierwsze auto ma pełny bak i 0% uszkodzeń bez opłaty

### Requirement: Garaż jako kryjówka
Wjazd do własnego garażu, gdy żaden radiowóz nie widzi gracza, SHALL zerować poziom poszukiwania. Wjazd w zasięgu wzroku policji MUST NOT zerować poziomu i MUST pokazać komunikat „Widzą cię — zgub ich najpierw”.

#### Scenario: Wjazd na oczach policji
- **WHEN** gracz z 2 gwiazdkami wjedzie do garażu, mając radiowóz 20 m za sobą
- **THEN** poziom się nie zmienia i pojawia się komunikat
