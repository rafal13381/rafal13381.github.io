## ADDED Requirements

### Requirement: Warsztat na mapie
Każda mapa SHALL mieć co najmniej jeden warsztat oznaczony na mapie i minimapie. Gdy gracz zatrzyma się na placu warsztatu, podpowiedź MUST zaproponować wejście (`E` lub przycisk). Wejście MUST wstrzymać jazdę, ruch uliczny wokół gracza i odliczanie zlecenia.

#### Scenario: Wjazd do warsztatu
- **WHEN** gracz zatrzyma się na placu warsztatu i naciśnie `E`
- **THEN** otwiera się widok warsztatu z autem gracza, a czas zlecenia stoi

#### Scenario: Wyjście z warsztatu
- **WHEN** gracz zamknie warsztat
- **THEN** wraca na plac warsztatu z zamontowanymi częściami i nowym lakierem widocznym na modelu

### Requirement: Części tuningowe z poziomami
Warsztat SHALL oferować kategorie, każdą z poziomami 0–3:
- **osiągi:** silnik, turbo, skrzynia biegów, zawieszenie, opony (w tym wariant driftowy), hamulce, wzmocnienie karoserii;
- **wygląd:** spojler, felgi, obniżenie, neon pod autem.

Każdy poziom MUST mieć cenę w monetach i jawny wpływ na parametry. Tuning MUST być zapisywany osobno dla każdego auta. Ceny MUST rosnąć z poziomem i z klasą auta.

#### Scenario: Zakup silnika
- **WHEN** gracz kupi silnik poziomu 1 dla Kombi, mając wystarczająco monet
- **THEN** monety maleją o cenę, przyspieszenie i prędkość maksymalna Kombi rosną, a inne auta pozostają bez zmian

#### Scenario: Za mało monet
- **WHEN** gracz ma mniej monet niż cena poziomu
- **THEN** przycisk zakupu jest wyłączony i pokazuje brakującą kwotę

#### Scenario: Opony driftowe
- **WHEN** gracz zamontuje opony driftowe
- **THEN** przyczepność tylnej osi maleje, a auto łatwiej wchodzi w poślizg

### Requirement: Animacje montażu
Zakup części SHALL uruchomić animację w widoku warsztatu:
1. podnośnik unosi auto;
2. część dolatuje do punktu montażu;
3. pojawia się błysk lub iskry;
4. auto osiada ze sprężystym ugięciem;
5. paski parametrów płynnie przechodzą z wartości „przed” do „po”.

Kamera MUST krążyć wokół auta, a gracz MUST móc ją obracać przeciąganiem. Animacja MUST trwać 1–3 s i dać się pominąć kliknięciem. Przy `prefers-reduced-motion: reduce` zmiany MUST pojawiać się od razu, bez ruchu kamery i lotu części.

#### Scenario: Montaż spojlera
- **WHEN** gracz kupi spojler poziomu 2
- **THEN** spojler przylatuje na tył auta, pojawiają się iskry, auto osiada, a model ma spojler po zakończeniu animacji

#### Scenario: Ograniczony ruch
- **WHEN** system ma włączone `prefers-reduced-motion` i gracz kupi część
- **THEN** część pojawia się od razu na aucie, a paski parametrów zmieniają się bez animacji

### Requirement: Podgląd parametrów przed zakupem
Po zaznaczeniu poziomu części, zanim gracz zapłaci, panel warsztatu SHALL pokazać porównanie parametrów (prędkość maks., przyspieszenie, prowadzenie, przyczepność przód/tył, hamowanie, wytrzymałość) jako paski z zaznaczoną różnicą.

#### Scenario: Porównanie turbo
- **WHEN** gracz najedzie lub dotknie turbo poziomu 2
- **THEN** pasek przyspieszenia pokazuje obecną wartość i przyrost innym odcieniem

### Requirement: Lakier, wykończenie i drugi kolor
Warsztat SHALL pozwalać zmienić kolor auta z palety (co najmniej 16 kolorów i własny kolor z próbnika). Do wyboru MUST być wykończenie: połysk, metalik albo mat. Gracz MUST móc wybrać też drugi kolor dla dachu lub pasów. Zmiana MUST być widoczna na żywo przed zapłatą i cofnięta po rezygnacji. Lakierowanie MUST kosztować monety i animować przejście koloru po karoserii.

#### Scenario: Podgląd koloru bez zakupu
- **WHEN** gracz wybierze kolor zielony matowy, a potem zamknie warsztat bez płacenia
- **THEN** auto ma poprzedni lakier

#### Scenario: Lakierowanie
- **WHEN** gracz zapłaci za czerwony metalik z czarnym dachem
- **THEN** kolor przechodzi falą po karoserii, a po wyjściu auto jest czerwone metalik z czarnym dachem i tak zostaje po odświeżeniu strony
