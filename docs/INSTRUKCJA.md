# Portal Aukcyjny — instrukcja obsługi

Instrukcja użytkownika portalu aukcyjnego samochodów używanych. Portal służy do
sprzedaży pojazdów przez importera w formie **aukcji**, w których **dealerzy**
składają oferty (kwoty **brutto**). Dostępny pod adresem, który przekaże
administrator (np. `https://aukcje.motortest.pl`).

> **Skrót:** Importer wystawia pojazd → ustawia aukcję → dealerzy licytują →
> po zakończeniu importer wybiera zwycięzcę. Wszystko dzieje się w jednym,
> przejrzystym procesie.

---

## Spis treści

1. [Logowanie i konto](#1-logowanie-i-konto)
2. [Role użytkowników](#2-role-użytkowników)
3. [Dla dealera — jak licytować](#3-dla-dealera--jak-licytować)
4. [Dla importera — od ogłoszenia do rozstrzygnięcia](#4-dla-importera--od-ogłoszenia-do-rozstrzygnięcia)
5. [Dla administratora — konfiguracja portalu](#5-dla-administratora--konfiguracja-portalu)
6. [Etapy procesu (lejek)](#6-etapy-procesu-lejek)
7. [Najczęstsze pytania (FAQ)](#7-najczęstsze-pytania-faq)
8. [Słowniczek pojęć](#8-słowniczek-pojęć)

---

## 1. Logowanie i konto

1. Wejdź na adres portalu — zobaczysz stronę logowania z logo i nazwą portalu.
2. Podaj **e-mail** i **hasło**. Konto zakłada administrator; przy pierwszym
   logowaniu skorzystaj z linku „ustaw hasło" z wiadomości e-mail (jeśli maile
   są włączone) lub z hasła przekazanego przez administratora.
3. Nie pamiętasz hasła? Użyj **„Nie pamiętam hasła"** — dostaniesz link do
   ustawienia nowego (o ile skonfigurowano wysyłkę e-mail).
4. Po zalogowaniu w prawym górnym rogu znajdziesz menu użytkownika:
   **Profil** (zmiana hasła i danych), **Instrukcja**, **Regulamin**, **Wyloguj**.

Menu boczne oraz dostępne funkcje zależą od Twojej **roli**.

---

## 2. Role użytkowników

| Rola | Co może |
|------|---------|
| **Dealer** | Przegląda trwające aukcje, licytuje, śledzi swoje oferty. |
| **Importer** (pracownik) | Wystawia ogłoszenia, prowadzi aukcje, rozstrzyga je, zarządza słownikami. |
| **Administrator** | Wszystko co importer + zarządzanie użytkownikami i konfiguracją portalu (branding, SMTP, klucze API, regulamin). |

Każdy użytkownik ma wbudowaną **Instrukcję** dopasowaną do swojej roli
(menu boczne → „Instrukcja").

---

## 3. Dla dealera — jak licytować

### Zasada działania

Widzisz **trwające aukcje**. Przy każdej pokazujemy **aktualnie najwyższą ofertę**
oraz **Twój status** — nie widzisz kwot innych dealerów. Wszystkie kwoty są **brutto**.

### Krok po kroku

1. **Aukcje** — otwórz listę i wybierz pojazd.
2. **Sprawdź pojazd** — w zakładkach przejrzyj: *Dane pojazdu*, *Wyposażenie*,
   *Szkody* (jeśli są) oraz zdjęcia.
3. **Złóż ofertę** — wpisz kwotę i kliknij **„Złóż ofertę"**.
   - Minimalna oferta = *aktualnie najwyższa + postąpienie* (albo *cena
     wywoławcza*, gdy nie ma jeszcze ofert).
   - Przycisk **„Min."** podpowiada najniższą dopuszczalną kwotę.
4. **Pilnuj końca** — licznik odlicza czas do zakończenia; w ostatnich minutach
   widać sekundy.
5. **Rozstrzygnięcie** — po zakończeniu aukcji importer wybiera zwycięzcę
   (nie dzieje się to automatycznie). Dowiesz się, czy wygrałeś.

### Statusy Twojej oferty

- 🟢 **Prowadzisz** — masz obecnie najwyższą ofertę.
- 🟠 **Przebity** — ktoś zaoferował więcej; możesz przebić.
- ⚪ **Brak oferty** — jeszcze nie licytujesz.

### „Anti-sniping" (przedłużanie na finiszu)

Jeśli złożysz ofertę tuż przed końcem, aukcja może się **automatycznie przedłużyć**
o kilka minut. To uczciwe zabezpieczenie — nikt nie „wyrwie" wygranej w ostatniej
sekundzie, każdy ma szansę odpowiedzieć.

### Moje oferty

Zakładka **„Moje oferty"** to historia Twoich licytacji wraz z wynikami
(wygrana / przegrana / w toku).

---

## 4. Dla importera — od ogłoszenia do rozstrzygnięcia

Cały proces prowadzisz w jednym miejscu: **„Aukcje i ogłoszenia"**. To jedna
tabela (lejek) łącząca ogłoszenia z aukcjami:

- **u góry** aukcje wymagające decyzji i trwające,
- **niżej** ogłoszenia przygotowane (gotowe / szkice),
- **na dole** sprawy zamknięte (rozstrzygnięte / anulowane).

### Krok po kroku

1. **Nowe ogłoszenie** — kliknij przycisk i uzupełnij dane. Zakładki:
   - **Dane pojazdu** — VIN, marka/model (ze słownika, model zależny od marki),
     rok, przebieg, silnik, paliwo, kolor, ceny.
   - **Wyposażenie** — zaznacz cechy pojazdu wg słownika.
   - **Zdjęcia** — wgraj galerię (pierwsze zdjęcie = główne).
   - **Szkody** — dodaj opis, kwotę i zdjęcia każdej szkody. Dealer zobaczy je
     przed licytacją.
2. **Ceny netto/brutto** przeliczają się automatycznie na podstawie **rodzaju
   zakupu** i **stawki VAT** (definiowanych w słownikach).
3. **Publikacja** — zmień status na *Opublikowane*, gdy dane są kompletne.
4. **Wystaw na aukcję** — w ogłoszeniu wejdź w zakładkę **Aukcja** i ustaw:
   - **początek** i **koniec** aukcji,
   - **cenę wywoławczą** (minimalna pierwsza oferta, brutto),
   - **minimalne postąpienie** (krok licytacji),
   - **anti-sniping** (o ile minut przedłużać koniec przy ofercie na finiszu;
     `0` = wyłączone),
   - opcjonalnie **autostart**.
5. **Prowadzenie** — na liście śledzisz status, liczbę ofert i najwyższą ofertę
   na żywo. Otwierając aukcję, widzisz **wszystkich oferentów** wraz z danymi.
6. **Rozstrzygnięcie** — po zakończeniu aukcja trafia do stanu
   **„Do rozstrzygnięcia"** (na górze listy). Otwórz ją i kliknij
   **„Rozstrzygnij"**, wybierając zwycięską ofertę. Zwycięzca zostaje
   powiadomiony (jeśli włączono e-maile).
7. **Brak zwycięzcy?** Użyj **„Wystaw ponownie" (relist)** — nowy cykl licytacji
   z tymi samymi parametrami; poprzednie, nierozstrzygnięte oferty są czyszczone.
   Aukcję możesz też **anulować**.

### Słowniki

W menu **Słowniki** dostosujesz dane wybierane w formularzach:

- **Wyposażenie** — grupy i pola cech (ABS, kamery, klimatyzacja itd.).
- **Marki i modele** — dodawanie i porządkowanie; model zależny od marki.
  Po zmianie nazwy zduplikowane pozycje są scalane.
- **Cechy pojazdu** — rodzaje paliwa (z obsługą pól baterii dla EV/hybryd),
  segmenty, kolory zewnętrzne, stawki VAT, rodzaje zakupu.

---

## 5. Dla administratora — konfiguracja portalu

Administrator ma wszystkie funkcje importera oraz dodatkowe sekcje.

### Użytkownicy

- Zakładaj konta **importerów** i **dealerów**, ustaw rolę.
- Nowy użytkownik otrzymuje link do **ustawienia hasła** (zaproszenie) —
  możesz też wysłać **reset hasła**.
- Konta można dezaktywować.

### Ustawienia portalu

- **Nazwa portalu, logo, favicon** — widoczne w menu i na stronie logowania.
- **Dane kontaktowe / tekst pomocy** — pojawiają się w oknie „Pomoc" i w Instrukcji.
- **SMTP** — skrzynka `noreply` do powiadomień i zaproszeń. Możesz wysłać
  **wiadomość testową**, aby sprawdzić konfigurację. (Bez SMTP portal działa,
  ale zamiast maili pokazuje linki do ustawienia hasła.)
- **Klucze API** (`pak_…`) — dostęp programistyczny „w imieniu" wybranego konta
  (dziedziczy jego rolę). Klucz pokazywany jest **tylko raz** przy tworzeniu;
  w bazie trzymany jest wyłącznie jego skrót.
- **Regulamin** — edytujesz treść w polu tekstowym. Zapisany regulamin jest
  widoczny dla wszystkich użytkowników w zakładce **„Regulamin"**. Data ostatniej
  zmiany jest pokazywana automatycznie.

### Bezpieczeństwo

- Hasło SMTP **nigdy** nie jest zwracane przez API — widać tylko informację, że
  jest ustawione.
- Klucze API dziedziczą rolę właściciela — nadawaj je rozważnie.

---

## 6. Etapy procesu (lejek)

Każdy wiersz na liście „Aukcje i ogłoszenia" ma **Etap**. Kolejność od góry
odpowiada „pilności":

| Etap | Znaczenie | Pozycja |
|------|-----------|---------|
| 🟠 **Do rozstrzygnięcia** | Aukcja skończyła się czasowo — czeka na decyzję importera. | Na samej górze |
| 🟢 **Trwa licytacja** | Aukcja aktywna, przyjmuje oferty. | Wysoko |
| 🔵 **Zaplanowana** | Ustawiony termin startu w przyszłości. | Wyżej |
| 🩵 **Gotowe do aukcji** | Ogłoszenie opublikowane, jeszcze bez aukcji. | Środek |
| ⚪ **Szkic** | Ogłoszenie w przygotowaniu. | Niżej |
| 🟡 **Rozstrzygnięta** | Aukcja ma zwycięzcę. | Nisko |
| 🔴 **Anulowana** / **Zarchiwizowane** | Sprawy zamknięte. | Na dole |

W obrębie etapu sortujemy sensownie: trwające i kończące się — wg **najbliższego
końca**, zaplanowane — wg **najbliższego startu**, przygotowane i zamknięte —
wg **ostatniej zmiany** (najnowsze na górze).

---

## 7. Najczęstsze pytania (FAQ)

**Czy dealerzy widzą swoje oferty nawzajem?**
Nie. Dealer widzi tylko *aktualnie najwyższą ofertę* i swój status
(*Prowadzisz / Przebity*). Pełną listę oferentów widzi wyłącznie importer.

**Czy zwycięzca jest wybierany automatycznie?**
Nie. Po zakończeniu aukcji importer **ręcznie** wskazuje zwycięską ofertę
(daje to elastyczność, np. gdy najwyższa oferta jest nierealna).

**Co to jest anti-sniping?**
Mechanizm przedłużania aukcji, gdy oferta wpłynie tuż przed końcem — aby każdy
miał szansę odpowiedzieć. Liczbę minut ustawia importer przy tworzeniu aukcji.

**Czy zdjęcia i logo przetrwają aktualizację portalu?**
Tak — pliki trzymane są na trwałym wolumenie danych.

**Jak dodać nową markę / model / kolor?**
Importer lub administrator dodaje je w **Słownikach** (model jest zależny od
marki). Nowe pozycje od razu są dostępne w formularzu ogłoszenia.

**Nie przychodzą e-maile.**
Sprawdź w *Ustawienia → SMTP* i wyślij wiadomość testową. Bez SMTP portal
zamiast maili pokazuje linki (np. do ustawienia hasła).

---

## 8. Słowniczek pojęć

- **Cena wywoławcza** — minimalna kwota pierwszej oferty (brutto).
- **Postąpienie** — minimalny krok podbicia oferty.
- **Anti-sniping** — automatyczne przedłużenie aukcji przy ofercie na finiszu.
- **Rozstrzygnięcie** — ręczne wskazanie zwycięskiej oferty przez importera.
- **Relist (wystaw ponownie)** — ponowne uruchomienie zakończonej/anulowanej
  aukcji z tymi samymi parametrami.
- **Lejek** — jedna lista łącząca ogłoszenia i aukcje jako jeden proces.
- **Klucz API (`pak_…`)** — token dostępu programistycznego do portalu.

---

*W razie pytań skorzystaj z danych kontaktowych w oknie „Pomoc" (górny pasek)
lub w zakładce „Instrukcja".*
