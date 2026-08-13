# Portal Aukcyjny — samochody używane

Portal aukcyjny dla importera samochodów. Importer wystawia pojazdy, dealerzy licytują
(kwota **brutto**). Model aukcji: **hybrydowy** — dealer widzi tylko aktualnie najwyższą ofertę
i czy prowadzi. Zwycięzcę **importer wskazuje ręcznie** po zakończeniu aukcji.

## Stack

- **Backend:** Fastify 5 + Prisma 6 (PostgreSQL) + JWT + Zod + bcrypt (TypeScript, ESM). Port **4900**.
- **Frontend:** Next.js 16 (App Router) + React 19 + Ant Design 6 + SWR + Zustand. Port **4901**.

## Role

| Rola | Uprawnienia |
|------|-------------|
| `ADMIN` | pełny dostęp, zarządzanie użytkownikami |
| `IMPORTER_EDITOR` | wystawianie ogłoszeń, zarządzanie aukcjami i słownikiem |
| `DEALER` | przeglądanie aukcji, licytacja (1 konto = 1 dealer) |

## Uruchomienie

### 1. Baza danych
Wymagany PostgreSQL. Domyślny `DATABASE_URL` (backend/.env):
`postgresql://postgres:postgres@127.0.0.1:5432/portal_aukcyjny_db`

```bash
# utworzenie bazy (jeśli nie istnieje)
createdb portal_aukcyjny_db   # lub: psql -c "CREATE DATABASE portal_aukcyjny_db"
```

### 2. Backend
```bash
cd backend
npm install
npx prisma migrate dev        # migracja schematu
npm run prisma:seed           # słownik wyposażenia + konta demo + przykładowa aukcja
npm run dev                   # http://localhost:4900
```

### 3. Frontend
```bash
cd frontend
npm install
npm run dev                   # http://localhost:4901
```

## Konta demo (po seedzie)

| E-mail | Hasło | Rola |
|--------|-------|------|
| `admin@portal.local` | `admin123` | Administrator |
| `importer@portal.local` | `importer123` | Importer (wystawiający) |
| `dealer1@portal.local` | `dealer123` | Dealer |
| `dealer2@portal.local` | `dealer123` | Dealer |

Utworzenie własnego admina: `cd backend && npm run admin:create -- email@x.pl haslo "Imię Nazwisko"`
(Na produkcji pierwszy admin tworzy się automatycznie z `ADMIN_EMAIL`/`ADMIN_PASSWORD`.)

## Konta, zaproszenia i e-mail

- **Dealerzy — dwie ścieżki:** samodzielna rejestracja (`/rejestracja`) **lub** importer zakłada konto i wysyła **link „ustaw hasło"** (zaproszenie). Hasła nie są nigdzie przekazywane jawnie.
- **Reset hasła:** `/przypomnienie` → e-mail z linkiem (strona `/ustaw-haslo?token=...`). Tokeny: zaproszenie 7 dni, reset 2 godz., jednorazowe.
- **E-mail = SMTP importera (noreply):** konfigurowalny **w panelu admina → Ustawienia** (host, port, login, hasło, nadawca) z przyciskiem „wyślij testowy e-mail"; alternatywnie przez `SMTP_*` w env (fallback). Hasło SMTP nie jest zwracane do przeglądarki. **Bez SMTP maile są wyłączone**, a linki zaproszeń/resetu zwraca API — portal działa bez maili.
- **Klucze API:** w panelu admina → Ustawienia można wygenerować klucz (`pak_…`) działający „w imieniu" wybranego konta (dziedziczy rolę). Użycie: nagłówek `x-api-key: pak_…` lub `Authorization: Bearer pak_…`. Klucz pokazywany jest raz; w bazie tylko hash. Przydatne do weryfikacji zdeployowanego portalu z zewnątrz.
- **Powiadomienia dealerów** (gdy SMTP włączony): przebicie oferty, zakończenie aukcji (do prowadzącego), wygrana.
- **Hardening:** rate-limit na logowaniu i resecie, CORS z `CORS_ORIGINS`, brak enumeracji kont przy resecie.

## Deploy (produkcja)

Docker Compose w konwencji „Wzór API" — zob. [deploy/README.md](deploy/README.md) i [deploy/prod/.env.example](deploy/prod/.env.example).
Skrót: uzupełnij `.env` → `docker compose -f deploy/prod/docker-compose.yml up -d --build`. Uploady (zdjęcia/logo) trzyma wolumen `uploads_data`; NIE uruchamiaj seeda demo na produkcji.

## Struktura

```
backend/
  prisma/schema.prisma            # User, Listing (wszystkie pola), EquipmentGroup/Field/ListingEquipment, Photo, Auction, Bid
  prisma/equipment-dictionary.ts  # definicja słownika (16 grup, ~97 pól)
  prisma/seed.ts
  src/
    core/                         # database, auth, middlewares (role), exceptions, moduleLoader
    modules/
      auth/        # logowanie, rejestracja dealera, /me, zmiana hasła
      users/       # CRUD użytkowników (admin)
      equipment/   # słownik wyposażenia
      listings/    # CRUD ogłoszeń + wyposażenie ogłoszenia
      media/       # upload galerii, zdjęcie główne
      auctions/    # cykl życia aukcji, ręczne rozstrzyganie, sweeper statusów
      bids/        # składanie ofert (brutto), moje oferty
      settings/    # ustawienia portalu: nazwa, logo, favicon, kontakt/pomoc (publiczny branding + zapis admina)
frontend/
  src/app/
    login, rejestracja
    (panel)/dealer/     # aukcje, aukcje/[id] (licytacja), moje-oferty
    (panel)/importer/   # aukcje (+rozstrzyganie), ogloszenia (+formularz/galeria/wyposażenie), slownik, uzytkownicy
```

## Model aukcji (podsumowanie decyzji)

- **Kwota licytacji:** brutto.
- **Widoczność (hybryda):** dealer widzi aktualnie najwyższą ofertę + status "Prowadzisz/Przebity", nie widzi kwot konkurencji.
- **Postąpienie:** nowa oferta ≥ najwyższa + `minPostapienie`; pierwsza oferta ≥ `cenaWywolawcza`.
- **Blokada:** nie można przebić własnej prowadzącej oferty.
- **Anti-sniping (przedłużanie na finiszu):** pole `antiSnipingMinutes` na aukcji (domyślnie **5 min**, 0 = wyłączone, konfigurowalne przez importera). Jeśli oferta wpłynie, gdy do końca zostało ≤ N minut, koniec przesuwa się tak, by zostało dokładnie N minut od teraz — konkurencja zawsze zdąży zareagować. Dealer dostaje komunikat „Aukcja przedłużona".
- **Rozstrzygnięcie:** po zakończeniu (czasowym) importer ręcznie akceptuje zwycięską ofertę.
- **Wystaw ponownie (relist):** zakończoną bez zwycięzcy (ENDED) lub anulowaną aukcję można wystawić ponownie — restart cyklu z tymi samymi parametrami (cena, postąpienie, anti-sniping, czas trwania), czyszcząc poprzednie oferty. Niedozwolone dla rozstrzygniętych (AWARDED).
- **Timery:** żywe odliczanie do końca aukcji; w ostatnich 15 min pokazywane są sekundy (MM:SS) i wyróżnienie kolorem, w ostatniej minucie pulsujący czerwony.
- **Statusy:** DRAFT → SCHEDULED → ACTIVE → ENDED → AWARDED (lub CANCELLED). Sweeper co 30 s aktualizuje statusy wg czasu.

## Grupy mailingowe (marki dealerów)

Marki ze słownika pojazdów pełnią podwójną rolę: opisują pojazd i są **grupami
mailingowymi**. Administrator przypisuje dealerowi marki w karcie użytkownika
(*Użytkownicy → Edytuj → Marki*), a importer przy wystawianiu aukcji wybiera,
do których grup ją kieruje.

- **Aukcja „dla wszystkich"** (domyślnie) — widoczna dla każdego dealera.
- **Aukcja kierowana do grup** — widoczna **tylko** dla dealerów mających którąś
  z jej marek. Pozostali nie zobaczą jej na liście, dostaną 404 przy wejściu wprost
  na adres i nie złożą oferty. Ta sama reguła decyduje o tym, kto dostaje e-mail.
- Dealer **bez przypisanych marek** widzi wyłącznie aukcje otwarte dla wszystkich.
- Wyjątek: dealer, który już złożył ofertę, zachowuje dostęp do aukcji, nawet jeśli
  grupy zostaną potem zawężone — inaczej straciłby wgląd we własne oferty.
- Marki używanej jako grupa (przez dealera albo aukcję) nie da się usunąć ze słownika
  — API odmawia z wyjaśnieniem, zamiast po cichu skasować przypisania kaskadą.

E-mail o starcie aukcji idzie **raz**, w momencie przejścia aukcji w ACTIVE
(ręcznie, autostartem albo przez sweepera). „Wystaw ponownie" ogłasza nowy cykl
całej grupie docelowej, nie tylko dawnym uczestnikom. Wysyłki są zapisywane
w dzienniku (zakładka *Wysyłki* na karcie aukcji): co, kiedy i do ilu dealerów.

## Przedaukcje (zapowiedzi) i raporty „planowana aukcja za…"

Pojazd można wystawić jako **przedaukcję** — zapowiedź z orientacyjnym terminem,
bez licytacji (*Ogłoszenie → zakładka Aukcja → Przedaukcja*). Status `PREAUCTION`.

- Dealerzy z grup docelowych widzą ją w zakładce **Planowane aukcje**
  (`/dealer/zapowiedzi`) — bez ceny wywoławczej i pełnego VIN-u, bo to jeszcze nie oferta.
- **Automatyczne raporty:** w progach ustawionych w *Ustawieniach → Zapowiedzi
  przedaukcyjne* (domyślnie `60,30` — dwa miesiące i miesiąc przed terminem).
  Każdy próg wysyła się **raz na przedaukcję**; progi działają pasmowo, więc
  zapowiedź dodana 20 dni przed terminem wyśle tylko raport 30-dniowy, a nie oba
  naraz. Puste pole progów = automat wyłączony.
- **Wysyłka ręczna:** przycisk „Wyślij zapowiedź teraz" na karcie przedaukcji —
  działa niezależnie od progów i można jej użyć wielokrotnie.
- Jeden e-mail obejmuje wszystkie pozycje danej wysyłki, więc dealer zapisany na
  trzy marki dostaje jedną wiadomość z trzema pojazdami, a nie trzy osobne.
- **Zamiana w aukcję:** uzupełnij start i koniec (*Edytuj*), potem „Uruchom" —
  zapowiedź staje się normalną aukcją i idzie powiadomienie o starcie.

Zadania cykliczne: statusy aukcji co 30 s, zapowiedzi przedaukcyjne co 10 min.
Oba mają wartownika przed nałożeniem się przebiegów (podwójna wysyłka).

# 2026Q3-Portal-Aukcyjny
