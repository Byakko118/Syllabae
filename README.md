# **✒️ Syllabae - Dokumentacja Techniczna**

**Syllabae** to SPA do pisania tekstów pod rytm. Pomaga liczyć sylaby i szukać rymów, żebyś nie musiał tego robić na palcach. Technologicznie: Vue 3 na froncie, Web Workers do mielenia danych i Web Audio API, żeby metronom trzymał tempo.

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
* Dyftongi: Wyłapujemy sytuacje typu *au* (jedna sylaba w *auto*) kontra *o-u* (dwie w *oaza*).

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

**Algorytm:** Przy każdym scrollu przeliczamy wysokość linii. Jeśli linia w edytorze jest wyższa (bo tekst się zawinął), dodajemy odpowiedni margin w liczniku sylab. Matematyka nudna, ale działa - cyferki trzymają się swoich wersów.

## **💾 Optymalizacja**

### **Słownik (slownik.txt)**

Oryginalny SUBTLEX z OSF jest wielki i pełen śmieci. Przeczyściłem go skryptem w Pythonie - wyleciały archaizmy i słowa, których nikt nie używa. Został czysty tekst, który Worker wciąga do RAM-u bez problemu.

### **Stan (Vue)**

Bez zbędnych bibliotek typu Pinia. Zmienne są reaktywne. Jak zmienisz BPM, reszta komponentów po prostu o tym wie. Wystarczy.

## **🎨 CSS (Glassmorphism)**

Wygląda ładnie, ale rozmycie tła (backdrop-filter) zjada GPU. Użyłem warstw i will-change, żeby te animowane kryształki w tle nie powodowały klatkowania przy szybkim pisaniu.

## **🎤 Narzędzia warsztatowe (v1.6)**

Wszystko działa lokalnie w przeglądarce, bez backendu i bez generowania tekstu przez AI. Edytor to nadal zwykły `<textarea>`, a dodatki siedzą w rynnie z sylabami i w pasku narzędzi nad nią.

* **Rymy o tej samej liczbie sylab** - wyniki wyszukiwarki są filtrowane do długości szukanego słowa (przełącznik "tylko N-sylabowe").
* **Litery schematu** (A, B, C…) przy każdej linii - tylko rymy dokładne. Rym gramatyczny (np. *-anie*, *-łem*, *-ości*) ma przygaszoną literę z dopiskiem `gr`, rym "szlachetny" świeci.
* **Cele sylab (opt-in)** - "Przypnij", "Jak wyżej", "Wyczyść"; rynna pokazuje `11/10` i podświetla niezgodność na ciepło, nie na czerwono.
* **Autozapis i kopiowanie** - szkic ląduje w `localStorage` (`syllabae.draft.v1`), przycisk w nagłówku kopiuje sam tekst.
* **Sekcje** - linie `[Zwrotka]`, `[Refren]`, `[Bridge]`, `[Pre-chorus]`, `[Outro]`, `[Intro]` mają 0 sylab, znak `§` i zaczynają schemat od nowa.
* **Gęstość rapu** - chipy 8 / 12 / 16 / własna ustawiają cel dla całej sekcji jednym kliknięciem.
* **Wariant alternatywny linii** - "Zapisz alt" / "Zamień", podpowiedź `~N` w rynnie.
* **Rym składany** - fioletowe `⋯`, gdy końcówka kilku słów pasuje samogłoskami do innej linii (np. *po co mi* / *sokoli*). Tylko wykrywanie.
* **Puls metronomu** - duże, numerowane kropki w panelu i mały puls w nagłówku, gdy panel jest zamknięty.

### **Strefa gęstości (v1.7)**

Chipy gęstości nadal *ustawiają* liczbę (cel), a przełącznik **Tryb** mówi, *jak ściśle* ją liczyć.

* **Strefa ±2** (domyślnie) - linia trzyma cel, gdy różni się od niego najwyżej o 2 sylaby (cel 12 → 10–14 na zielono). To strefa do planowania, a nie ocena, czy tekst siedzi w bicie.
* **Dokładnie** - stare zachowanie: zielono tylko przy identycznej liczbie (przydaje się do refrenów i ćwiczeń).
* **Skok gęstości** - w trybie Strefa licznik linii dostaje kropkowane podkreślenie, gdy różni się od poprzedniej linii o 5+ sylab. Pusta linia i znacznik sekcji przerywają porównanie.
* **Z BPM** - pokazuje sugerowaną strefę z tempa metronomu (np. ~12 ±2 przy 90 BPM) i ustawia ją dla sekcji dopiero po kliknięciu **Zastosuj**. Zmiana BPM później niczego nie przestawia. Przy trapie w half-time popraw ręcznie.
* Tryb zapisuje się w szkicu (`matchMode` w `syllabae.draft.v1`).

Testy: `node --test tests/*.test.js`.
