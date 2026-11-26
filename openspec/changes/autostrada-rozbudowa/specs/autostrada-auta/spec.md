## ADDED Requirements

### Requirement: Modele aut z własną sylwetką
Każde auto SHALL mieć model zbudowany z profilu bocznego. Model MUST zawierać:
- zaokrągloną karoserię z nadkolami;
- osobne szyby;
- felgi z ramionami;
- zderzaki i lusterka;
- światła przednie i tylne w kształcie dopasowanym do auta.

Żadne dwa auta gracza MUST NOT mieć tej samej sylwetki. Modele MUST być zbudowane z geometrii three.js bez zewnętrznych plików modeli.

#### Scenario: Rozpoznawalne auta
- **WHEN** gracz przegląda garaż z podglądem aut
- **THEN** Maluch, Kombi, Terenówka, Coupé, Elektryk i auta driftowe różnią się kształtem nadwozia, a nie tylko kolorem i rozmiarem

#### Scenario: Lakier z odbiciem
- **WHEN** auto z wykończeniem „metalik” jedzie po mapie
- **THEN** na karoserii widać refleks światła zmieniający się podczas obrotu auta

### Requirement: Modele ruchu ulicznego
Ruch uliczny SHALL używać co najmniej 4 osobnych, prostszych modeli cywilnych (np. hatchback, sedan, dostawczak, autobus/ciężarówka) w losowych kolorach, zamiast kopii aut gracza.

#### Scenario: Różnorodny ruch
- **WHEN** gracz jedzie przez centrum Miasta
- **THEN** widzi co najmniej trzy różne typy pojazdów ruchu ulicznego

### Requirement: Fizyka z osobną przyczepnością osi
Fizyka gracza SHALL liczyć siły boczne oddzielnie dla osi przedniej i tylnej. MUST uwzględniać typ napędu (`fwd`, `rwd`, `awd`) i transfer obciążenia przy gazie i hamowaniu. Krok symulacji MUST być stały, niezależny od liczby klatek. Hamulec ręczny MUST obniżać przyczepność tylnej osi.

#### Scenario: Jazda niezależna od FPS
- **WHEN** ten sam przejazd z tym samym wejściem jest wykonany przy 30 i 120 kl./s
- **THEN** trajektoria auta różni się o mniej niż 0,5 m na 100 m

#### Scenario: Dotychczasowe auta nadal stabilne
- **WHEN** gracz jedzie Maluchem lub Kombi i skręca przy 60 km/h bez ręcznego
- **THEN** auto nie wpada w niekontrolowany poślizg tylnej osi

### Requirement: Klasa aut driftowych
Garaż SHALL oferować co najmniej dwa auta driftowe z napędem RWD: budżetowe i topowe. Mają niższą przyczepność tylnej osi, większy maksymalny skręt kół i opis „drift”. Utrzymanie poślizgu gazem i kontrą MUST być w nich możliwe bez użycia ręcznego po zainicjowaniu driftu.

#### Scenario: Kontrolowany drift
- **WHEN** gracz w aucie driftowym wejdzie w zakręt przy 70 km/h, poderwie tył ręcznym, a potem trzyma gaz i kontruje
- **THEN** auto utrzymuje kąt poślizgu powyżej 20° przez co najmniej 2 s bez obrotu o 180°

### Requirement: Sterowanie dotykowe ręcznym
Na urządzeniach dotykowych pod planszą SHALL być przycisk hamulca ręcznego działający jak `spacja`.

#### Scenario: Drift na telefonie
- **WHEN** gracz na telefonie przytrzyma przycisk „Ręczny” w zakręcie
- **THEN** tył auta traci przyczepność tak samo jak po wciśnięciu spacji
