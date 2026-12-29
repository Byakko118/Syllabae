# **✒️ Syllabae - Dokumentacja Techniczna**

**Syllabae** to SPA do pisania piosenek i wierszy. Pomaga liczyć sylaby i szukać rymów, żebyś nie musiał tego robić na palcach. Technologicznie: Vue 3 na froncie, Web Workers do mielenia danych i Web Audio API, żeby metronom trzymał tempo.

Poniżej krótki opis tego, co tam się dzieje.

## **🧠 Architektura Systemu**

Całość jest sterowana zdarzeniami. Nie ma tu wielkiej filozofii - użytkownik klika/pisze, apka reaguje. Podzieliłem to na trzy niezależne kawałki, żeby sobie nie wchodziły w drogę:

### **Podział ról:**

1. **Główny Wątek (Main Thread / UI):** Tu siedzi Vue. Zajmuje się renderowaniem, łapaniem inputów i przesuwaniem tekstu. Ma być lekki, więc nie wrzucamy tu ciężkich obliczeń.  
2. **Worker (dict-worker.js):** To jest zaplecze. Jak trzeba przeszukać 100 tysięcy słów w słowniku albo przeanalizować fonetykę, robi to Worker w tle. Dzięki temu interfejs nie łapie freeza przy każdym zapytaniu o rym.  
3. **Audio Context:** Osobny moduł dla dźwięku. Ma swój własny zegar sprzętowy, więc nie obchodzi go, że JavaScript akurat jest zajęty renderowaniem divów.

## **⚙️ Kluczowe Algorytmy i Logika**

### **1\. Liczenie Sylab**

Polski język jest na tyle regularny, że dało się to ogarnąć Regexami bez zaprzęgania AI.

**Jak to działa (countSyllables):** Analizujemy słowa szukając jąder sylaby. Zasadniczo:

* Szukamy samogłosek {a, ą, e, ę, i, o, ó, u, y}.  
* Mamy reguły na "i" - algorytm wie, że w słowie *piasek* "i" tylko zmiękcza (nie tworzy sylaby), a w *pijak* już tak.  
* Dyftongi: Wyłapujemy sytuacje typu *au* (jedna sylaba w *auto*) kontra *o-u* (dwie w *oaza*). Na granicy przedrostka i w końcówkach *-eum*/*-eusz* liczymy osobno (*nie-ufny*, *muze-um*).

Licznik odświeża się w czasie rzeczywistym.

### **2\. Szukanie Rymów (Worker)**

Najcięższa operacja w systemie, więc siedzi w Workerze.

**Normalizacja (czyli żeby komputer "słyszał"):** Zanim porównamy słowa, musimy je sprowadzić do zapisu fonetycznego.

* Zamieniamy *ó* na *u*, *rz* na *ż*, *ch* na *h*.  
* **Ubezdźwięcznienie:** To ważny detal. *Chleb* kończy się na *b*, ale słychać *p*. Algorytm podmienia dźwięczne spółgłoski na końcu wyrazu, żeby *chleb* rymował się ze *sklep*.

**Dwa podejścia:**

1. **Dokładne:** Odwracamy stringi i szukamy najdłuższego wspólnego sufiksu. Proste i skuteczne.  
2. **Na samogłoski (Asonanse):** Jak nie ma idealnego rymu, wywalamy spółgłoski (np. *katedra* \-\> *a-e-a*) i szukamy czegoś o tej samej melodyce. Przydaje się w luźniejszych tekstach.

### **3\. Metronom (Timing)**

Używanie setInterval do muzyki w JS to amatorszczyzna, bo timer jak się okazało działa jak chce.

**Rozwiązanie:** Zastosowałem klasyczny wzorzec lookahead:

1. Bierzemy czas z audioContext.currentTime (zegar sprzętowy).  
2. Pętla w JS (nawet niedokładna) sprawdza tylko, czy "zaraz" trzeba coś zagrać.  
3. Jeśli tak, kolejkujemy dźwięk z wyprzedzeniem w buforze audio.

Efekt: Nawet jak główny wątek przymuli, dźwięk jest już zaplanowany i wystrzeli idealnie w punkt. Aczkolwiek tutaj występuje pewien błąd, który jest prosty do rozwiązania, ale jest na tyle śmieszny że postanowiłem go zostawić. Strona na alttabie buduje te dźwięki i gra je wszystkie na raz po wróceniu na stronę. Uznam to jako feature.

### **4\. Synchronizacja UI (Scroll)**

Licznik sylab to osobny element obok pola tekstowego. Muszą się przewijać razem, co jest upierdliwe, gdy tekst zawija się do nowej linii (word-wrap), a licznik nie.

**Algorytm:** Ukryta kopia tekstu o tej samej szerokości i foncie mówi, ile rzędów zajmuje każda linia. Przeliczamy to po zmianie tekstu albo szerokości edytora i tyle samo rzędów dostaje wiersz licznika. Matematyka nudna, ale działa - cyferki trzymają się swoich wersów.

## **💾 Optymalizacja**

### **Słownik (slownik.txt)**

Oryginalny SUBTLEX z OSF jest wielki i pełen śmieci. Przeczyściłem go skryptem w Pythonie - wyleciały archaizmy i słowa, których nikt nie używa. Został czysty tekst, który Worker wciąga do RAM-u bez problemu.

### **Stan (Vue)**

Bez zbędnych bibliotek typu Pinia. Zmienne są reaktywne. Jak zmienisz BPM, reszta komponentów po prostu o tym wie. Wystarczy.

## **🎨 CSS (motywy i Glassmorphism)**

Wygląda ładnie, ale rozmycie tła (backdrop-filter) zjada GPU. Użyłem warstw i will-change, żeby te animowane kryształki w tle nie powodowały klatkowania przy szybkim pisaniu.

## **🎤 Narzędzia warsztatowe (v1.6)**

Wszystko działa lokalnie w przeglądarce, bez backendu i bez generowania tekstu przez AI. Edytor to nadal zwykły `<textarea>`, a dodatki siedzą w rynnie z sylabami, pod przyciskiem **Cel** nad edytorem i w menu `⋮` przy bieżącej linii.

* **Rymy o tej samej liczbie sylab** - wyniki wyszukiwarki są filtrowane do długości szukanego słowa (przełącznik "tylko N-sylabowe").
* **Litery schematu** (A, B, C…) przy każdej linii - tylko rymy dokładne. Rym gramatyczny (np. *-anie*, *-łem*, *-ości*) ma przygaszoną literę z dopiskiem `gr`, rym "szlachetny" świeci.
* **Cele sylab (opt-in)** - w menu `⋮`: "Trzymaj N syl.", "Tyle co linia wyżej", "Bez celu w tej linii"; rynna pokazuje `11/10` i podświetla niezgodność na ciepło, nie na czerwono.
* **Autozapis i kopiowanie** - teksty lądują w `localStorage` (od v1.9 pod `syllabae.library.v1`), przycisk w nagłówku kopiuje tytuł i tekst bez liczników.
* **Sekcje** - linie `[Zwrotka]`, `[Refren]`, `[Bridge]`, `[Pre-chorus]`, `[Outro]`, `[Intro]`, `[Hook]`, `[Verse]`, `[Chorus]`, `[Mostek]`, `[Przedrefren]` mają 0 sylab, znak `§` i zaczynają schemat od nowa.
* **Cel sekcji** - przycisk **Cel** ustawia 8 / 12 / 16 / własną liczbę sylab dla całej sekcji.
* **Wariant linii** - "Zapisz jako wariant" w menu `⋮`, "Zamień" w pasku na dole edytora, podpowiedź `~N` w rynnie.
* **Rym składany** - fioletowe `⋯`, gdy końcówka kilku słów pasuje samogłoskami do innej linii (np. *po co mi* / *sokoli*). Tylko wykrywanie.
* **Puls metronomu** - duże, numerowane kropki w panelu i mały puls w nagłówku, gdy panel jest zamknięty.

### **Strefa gęstości (v1.7)**

Liczba w panelu **Cel** to cel, a pytanie "Jak dokładnie?" mówi, *jak ściśle* ją liczyć.

* **Około (±2)** (domyślnie) - linia trzyma cel, gdy różni się od niego najwyżej o 2 sylaby (cel 12 → 10–14 na zielono). To strefa do planowania, a nie ocena, czy tekst siedzi w bicie.
* **Co do sylaby** - zielono tylko przy identycznej liczbie (przydaje się do refrenów i ćwiczeń).
* **Skok gęstości** - w trybie "Około" licznik linii dostaje kropkowane podkreślenie, gdy różni się od poprzedniej linii o 5+ sylab. Pusta linia i znacznik sekcji przerywają porównanie.
* **Podpowiedź z tempa** - panel **Cel** proponuje liczbę z tempa metronomu (np. około 12 przy 90 BPM) i ustawia ją dopiero po kliknięciu **Użyj**. Zmiana BPM później niczego nie przestawia. Przy trapie w half-time popraw ręcznie.
* Tryb zapisuje się razem z tekstem (`matchMode`).

### **Prostszy edytor (v1.8)**

* Zamiast paska z 13 kontrolkami jest jeden przycisk **Cel** i menu `⋮` przy linii, którą piszesz. Menu pokazuje tylko to, co w danej chwili ma sens.
* Cel jest przypisany do sekcji: można go ustawić na pustej kartce, a nowe linie go przejmują. Nowa sekcja zaczyna z celem poprzedniej.
* Linia w trakcie pisania nie świeci na pomarańczowo, że jest za krótka - obok przycisku widać, ile brakuje.

### **Piosenka i Wiersz (v1.9)**

Ekran startowy pyta "Co piszesz?", zadaje jedno pytanie i otwiera edytor. Tryb można przełączyć w nagłówku w każdej chwili, nic przy tym nie ginie.

* **Piosenka** - cel sylab, metronom i przyciski `+ Zwrotka`, `+ Refren`, `+ Bridge`.
* **Wiersz** - formy: wolny, 8-, 11- i 13-zgłoskowiec, sonet, haiku, limeryk. Sylaby liczone co do jednej (limeryk ±2), metronom schowany.
* **Średniówka** - pionowa kreska po 5. sylabie (11-zgłoskowiec, sonet) albo po 7. (13-zgłoskowiec), jeśli wypada na granicy słów.
* **Układ rymów** - ABAB, AABB, ABBA, dla sonetu włoski albo szekspirowski. Litera w rynnie świeci, gdy rym się zgadza, fioletowa to rym luźny, pomarańczowa - brak rymu. Link "rym do „…”" otwiera wyszukiwarkę z właściwym słowem.
* **Moje teksty** - lista na ekranie startowym. Stary, pojedynczy szkic trafia na nią sam, a jego oryginał (`syllabae.draft.v1`) zostaje w przeglądarce. Teksty są tylko w tej przeglądarce, więc wyczyszczenie jej danych je usunie.
* Zasady form są w `poem-core.js`, lista tekstów w `library-core.js`.

### **Dwa motywy (v2.0)**

* **Piosenka** to scena nocą (granat, róż i cyjan z ekranu startowego), **Wiersz** to ciepły papier i szeryfowa Literata. Kolory siedzą w zmiennych na początku `style.css`, a `app.js` przełącza `data-theme` na `<html>`.
* Tekst ma w obu motywach kontrast co najmniej 4.5:1.
* Rynna jest spokojniejsza: litery dostają tylko linie, które się rymują, a puste linie nie pokazują zera.
* Znaczniki sekcji mają delikatne tło, więc strukturę widać na pierwszy rzut oka.
* Animacje wyłączają się, gdy system prosi o ograniczenie ruchu.

### **Podpowiedzi rymów podczas pisania (v2.1)**

* Panel obok tekstu (na telefonie pasek pod nim) sam pokazuje rymy do wcześniejszej linii tej strofy, która nie ma jeszcze pary. Jeśli czeka kilka linii, można wybrać, do której.
* W wierszu z układem rymów panel trzyma się układu. Przy haiku znika.
* Kliknięcie wstawia słowo przy kursorze, a kolejne kliknięcie podmienia je na następne, więc rymy da się przymierzać.
* Zielona ramka = z tym słowem linia trafia w cel sylab.
* Panel można ukryć krzyżykiem, a włączyć z powrotem w wyszukiwarce rymów.
* Panel nie podsuwa obelg wobec grup ludzi. Wyszukiwarka nadal zna cały słownik.

Testy: `node --test tests/*.test.js`.
