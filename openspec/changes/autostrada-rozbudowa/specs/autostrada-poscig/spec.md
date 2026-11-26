## ADDED Requirements

### Requirement: Mniej legalne zlecenia
Panel zleceń SHALL oferować obok kuriera zlecenia „szemrane” (np. nieoznakowana paczka, odstawienie auta, szybki kurs na czas). Nagroda MUST być 2–4× wyższa niż kurs legalny na tę samą odległość. Opis MUST jawnie podawać ryzyko (np. „ryzyko policji: średnie”). Przyjęcie zlecenia MUST wymagać potwierdzenia.

#### Scenario: Porównanie zleceń
- **WHEN** gracz otworzy panel zleceń
- **THEN** widzi kurs legalny i szemrany, a szemrany ma wyższą nagrodę i opis ryzyka

### Requirement: Szansa zainteresowania policji
Przy odbiorze szemranego zlecenia i co 20 s jazdy z ładunkiem gra SHALL losować, czy policja zaczyna poszukiwać gracza. Szansa MUST odpowiadać ryzyku z opisu. Trafienie MUST ustawić co najmniej 1 gwiazdkę i pokazać komunikat. Legalne zlecenia MUST NOT podnosić poziomu poszukiwania.

#### Scenario: Legalny kurs bez policji
- **WHEN** gracz wykonuje 10 legalnych zleceń bez łamania przepisów przy patrolach
- **THEN** poziom poszukiwania przez cały czas wynosi 0

### Requirement: Poziom poszukiwania
Gra SHALL utrzymywać poziom poszukiwania 0–5 gwiazdek, widoczny w HUD (puste i pełne gwiazdki, miganie podczas ucieczki).

Poziom MUST rosnąć przez:
- szemrane zlecenia;
- zderzenia z radiowozem;
- ucieczkę przed zatrzymaniem;
- jazdę powyżej 140 km/h lub drift w zasięgu wzroku patrolu.

Wyższy poziom MUST oznaczać więcej radiowozów i agresywniejszy pościg.

#### Scenario: Wzrost przy staranowaniu
- **WHEN** gracz z 1 gwiazdką uderzy w radiowóz
- **THEN** poziom rośnie do co najmniej 2 gwiazdek, a w pościgu jest więcej radiowozów

### Requirement: Policja na mapie
Przy poziomie 0 na mapie SHALL jeździć patrole (radiowozy z ruchu ulicznego z oznakowaniem i belką świateł). Przy poziomie ≥ 1 radiowozy MUST ścigać gracza po grafie dróg z włączonymi światłami. Radiowozy MUST pojawiać się poza kadrem. Od 4 gwiazdek policja MUST stawiać blokady na drodze przed graczem: radiowozy w poprzek i kolczatkę, która spowalnia i uszkadza auto. Radiowozy w pościgu MUST być widoczne na minimapie.

#### Scenario: Pościg po zlecenie
- **WHEN** losowanie przy szemranym zleceniu ustawi 1 gwiazdkę
- **THEN** w ciągu kilku sekund pojawia się radiowóz z migającymi światłami i jedzie za graczem

#### Scenario: Blokada
- **WHEN** gracz ma 4 gwiazdki i jedzie drogą szybkiego ruchu
- **THEN** przed nim pojawia się blokada, której ominięcie wymaga zjazdu lub przejazdu przez lukę

### Requirement: Ucieczka
Gdy żaden radiowóz nie widzi gracza (odległość poza zasięgiem lub przeszkoda) przez `5 + 3 × gwiazdki` s, gwiazdki SHALL migać przez 3 s, a potem zgasnąć do 0. Zauważenie gracza w tym czasie MUST przerwać ucieczkę. Wjazd do własnego garażu poza wzrokiem policji MUST od razu wyzerować poziom. Lakierowanie w warsztacie poza wzrokiem policji MUST zmniejszyć poziom o 2.

#### Scenario: Ucieczka przez boczne uliczki
- **WHEN** gracz z 2 gwiazdkami zgubi radiowozy za budynkami i przez 11 s nikt go nie widzi
- **THEN** gwiazdki migają, a po 3 s gasną i radiowozy odjeżdżają

#### Scenario: Kryjówka w garażu
- **WHEN** gracz z 3 gwiazdkami wjedzie niezauważony do własnego garażu
- **THEN** poziom spada do 0

### Requirement: Złapanie przez policję
Gdy radiowóz jest bliżej niż 6 m, a gracz jedzie wolniej niż 5 km/h przez 3 s, gra SHALL uznać gracza za złapanego. Postęp zatrzymania MUST być widoczny w HUD. Skutki złapania:
- mandat równy `40 × gwiazdki²` monet (nie więcej niż posiadane);
- utrata szemranego ładunku i zlecenia;
- poziom poszukiwania spada do 0.

#### Scenario: Zatrzymanie
- **WHEN** gracz z 2 gwiazdkami i 500 monetami utknie zablokowany przez radiowóz na 3 s
- **THEN** traci 160 monet i zlecenie, a gwiazdki gasną

### Requirement: Stan poszukiwania w zapisie
Poziom poszukiwania SHALL być zapisywany. Po wczytaniu strony z poziomem > 0 pościg MUST wznowić się dopiero po starcie jazdy, nie w trakcie pauzy.

#### Scenario: Odświeżenie w trakcie pościgu
- **WHEN** gracz z 2 gwiazdkami odświeży stronę
- **THEN** po „Ruszaj” nadal ma 2 gwiazdki, a radiowozy pojawiają się poza kadrem
