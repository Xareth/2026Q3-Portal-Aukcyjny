# Portal aukcyjny — deploy produkcyjny

Stack: PostgreSQL 16 + backend (Fastify + Prisma) + frontend (Next.js 16, standalone).
Wszystko uruchamiane przez Docker Compose. Konwencja wg wzorca "Wzór API".

## 1. Konfiguracja

Skopiuj plik przykładowy i wypełnij wartości:

```bash
cp deploy/prod/.env.example deploy/prod/.env
# uzupełnij POSTGRES_PASSWORD, SECRET_KEY, ADMIN_EMAIL, ADMIN_PASSWORD,
# domeny (FRONTEND_URL / CORS_ORIGINS / NEXT_PUBLIC_API_URL / NEXT_PUBLIC_API_ORIGIN)
# oraz opcjonalnie SMTP_*.
```

Generowanie sekretów:

```bash
openssl rand -base64 32   # POSTGRES_PASSWORD
openssl rand -hex 64      # SECRET_KEY
```

## 2. Build i start — wybierz wariant

Są trzy warianty (ten sam kod, różny sposób wpięcia w HTTPS/proxy):

### Wariant A — „pod klucz" z wbudowanym Caddy (zalecany na świeży serwer)
Automatyczny HTTPS (Let's Encrypt), jedna komenda, nie wymaga osobnego proxy.
W `.env` dodatkowo ustaw `DOMAIN` (np. `aukcje.przyklad.pl`) i `ACME_EMAIL`.
Wymaga: rekord A domeny → IP serwera oraz otwarte porty **80 i 443**.

```bash
docker compose -f deploy/prod/docker-compose.caddy.yml up -d --build
```

### Wariant B — reverse-proxy na hoście (ręczny nginx / Caddy w systemd)
Publikuje porty na `127.0.0.1` (frontend:4901, backend:4900); HTTPS robi proxy hosta.

```bash
docker compose -f deploy/prod/docker-compose.hostproxy.yml up -d --build
# następnie: nginx wg deploy/prod/nginx.conf.example + certbot,
#            albo Caddy na hoście z analogicznym routingiem.
```

### Wariant C — wspólny, kontenerowy reverse-proxy (jak we „Wzór API")
Dołącza frontend/backend do zewnętrznej sieci `web`, na której siedzi wspólne proxy.

```bash
docker network create web   # jeśli jeszcze nie istnieje
docker compose -f deploy/prod/docker-compose.yml up -d --build
```

Przy starcie backend automatycznie:
- uruchamia migracje bazy (`prisma migrate deploy`),
- tworzy pierwszego administratora z `ADMIN_EMAIL` / `ADMIN_PASSWORD`
  (tylko jeśli w bazie nie ma jeszcze konta admina).

> NIE uruchamiaj seeda demo na produkcji (`npm run prisma:seed`) — zawiera dane
> testowe. Na produkcji wystarczy automatyczny bootstrap admina powyżej.

## 2a. Aktualizacja istniejącej instalacji — wymagania

Sama procedura wgrywania nowej wersji — sekcja 3 niżej. Tu tylko to, czego
ta konkretna wersja wymaga w `.env`, żeby backend w ogóle wstał.

Wersja z utwardzonym bezpieczeństwem wprowadza twarde wymagania startowe.
Backend **odmówi startu w produkcji**, jeśli w `deploy/prod/.env` brakuje:

| Zmienna | Wymóg | Dlaczego |
|---|---|---|
| `SECRET_KEY` | min. 32 znaki | Brak cichego fallbacku na wartość z repozytorium — inaczej dało się podrobić token z rolą ADMIN. |
| `CORS_ORIGINS` | adres frontu | Przy ciasteczku sesyjnym odbijanie dowolnego `Origin` wpuszczałoby żądania z obcych domen. |
| `SESSION_TTL` | opcjonalna, domyślnie `24h` | Czas życia sesji. Format `30m`/`12h`/`7d` — inny kończy się ostrzeżeniem i wartością domyślną. |
| `TRUSTED_PROXY_HOPS` | opcjonalna, domyślnie `1` | Ile warstw proxy stoi przed backendem. Decyduje, który adres uznajemy za adres klienta. |
| `UPLOADS_REQUIRE_AUTH` | opcjonalna, domyślnie `true` | Czy pliki ogłoszeń wymagają zalogowania. Wyłącznik awaryjny — patrz niżej. |

### Zdjęcia i załączniki wymagają teraz sesji

Pliki ogłoszeń (galeria, dokumenty szkodowe, załączniki) nie są już publiczne —
wcześniej pobierał je każdy, kto znał adres, także z ogłoszeń w przygotowaniu.
Logo i favicon pozostają publiczne, bo pokazujemy je na ekranie logowania.

Przeglądarka wysyła ciasteczko sesji do `/uploads` tylko wtedy, gdy żądanie idzie
na tę samą domenę co portal. W obu wariantach z tego repo tak właśnie jest.
Gdyby jednak Wasze proxy kierowało `/uploads` inaczej i zdjęcia przestały się
wyświetlać, jest wyłącznik awaryjny — nie wymaga przebudowy obrazu:

```bash
echo 'UPLOADS_REQUIRE_AUTH=false' >> deploy/prod/.env
docker compose up -d backend
```

Sprawdź przed wdrożeniem:

```bash
grep -E '^(SECRET_KEY|CORS_ORIGINS)=' deploy/prod/.env
awk -F= '/^SECRET_KEY=/{print "SECRET_KEY ma", length($2), "znaków"}' deploy/prod/.env
```

Czego się spodziewać po wdrożeniu:

- **Wszyscy użytkownicy zostaną wylogowani** — token przeniesiony z `localStorage`
  do ciasteczka `httpOnly`. Wystarczy zalogować się ponownie.
- **Wymaga HTTPS** — ciasteczko sesji ma flagę `Secure`. Po HTTP logowanie nie zadziała.
- Nowe hasła muszą mieć min. 10 znaków (istniejące działają bez zmian).
- Edycja ogłoszenia z niepoprawnym VIN-em lub konta z niepoprawnym NIP-em zostanie
  odrzucona do czasu poprawienia danych — walidacja dotyczy zapisu, nie odczytu.

## 3. Wgrywanie nowej wersji na produkcję

Nasza produkcja stoi na `metaset-prod` (`167.235.134.238`) w katalogu
`/srv/aukcje/prod`, uruchomiona **wariantem C** (`deploy/prod/docker-compose.yml`,
wspólne proxy `caddy` dzielone z innymi projektami na tej maszynie).
Katalog jest klonem repozytorium śledzącym `origin/main`.

Wdrożenie to wgranie nowego kodu i przebudowa obrazów — dane (baza, wolumen
`uploads_data`) zostają nietknięte, migracje `prisma migrate deploy` wykonują się
same przy starcie backendu.

```bash
ssh root@167.235.134.238
cd /srv/aukcje/prod

# 1. Backup bazy — przed każdą aktualizacją, którą trudno cofnąć
cd deploy/prod && docker compose exec -T postgres pg_dump -U aukcje aukcje \
  > ~/backup-aukcje-$(date +%F-%H%M).sql && cd /srv/aukcje/prod

# 2. Nowy kod
git pull
git log --oneline -1        # sprawdź, że to faktycznie ta wersja

# 3. Przebudowa i restart (bez -d --build kontenery chodzą na starym obrazie)
cd deploy/prod
docker compose up -d --build

# 4. Kontrola
docker compose ps
docker compose logs --tail=50 backend
curl -s https://aukcje.motortest.pl/api/health
```

Można przebudować pojedynczą usługę — `docker compose up -d --build backend`
(lub `frontend`) — gdy zmiany dotyczą tylko jednej strony.

**Uwaga na cache builda.** Jeśli `--build` kończy się w ~1 sekundę zamiast kilku
minut, to znaczy, że Docker przebudował stary kod z cache — prawie zawsze dlatego,
że `git pull` nic nie zaciągnął. Sprawdź `git log --oneline -1`; w ostateczności
wymuś świeży build:

```bash
docker compose build --no-cache backend && docker compose up -d backend
```

Do 2026-08-05 katalog na serwerze był zwykłą kopią plików bez `.git` i `git pull`
cicho nie działał — stąd ten objaw. Teraz jest klonem, więc `git pull` działa normalnie.

Zmiana samych zmiennych środowiskowych (`deploy/prod/.env`) nie wymaga przebudowy —
wystarczy `docker compose up -d backend`, obraz zostaje ten sam.

### Cofnięcie wdrożenia

```bash
cd /srv/aukcje/prod
git log --oneline -5          # znajdź poprzedni commit
git checkout <commit>
cd deploy/prod && docker compose up -d --build
```

Jeśli nowa wersja dołożyła migracje bazy, samo cofnięcie kodu nie cofa schematu —
wtedy dodatkowo odtwórz bazę z dumpa z kroku 1:

```bash
docker compose exec -T postgres psql -U aukcje -d aukcje < ~/backup-aukcje-<data>.sql
```

## 3a. Konto techniczne (odzyskiwanie dostępu)

Portal bez aktywnego administratora jest nie do odratowania przez interfejs — nie ma
komu przywrócić roli ani odblokować konta. Dlatego backend potrafi utrzymywać
**konto techniczne**: administratora, którego nie da się usunąć ani dezaktywować
z panelu, a którego hasło pochodzi z konfiguracji serwera, nie z bazy.

Włącza się je dwiema zmiennymi w `deploy/prod/.env`:

```bash
TECHNICAL_EMAIL=serwis@aukcje.przyklad.pl
TECHNICAL_PASSWORD=<min. 10 znaków, np. openssl rand -base64 24>
```

Puste zmienne = konto nie powstaje. Po ich ustawieniu wystarczy `docker compose up -d backend`.

Czym różni się od `ADMIN_EMAIL` / `ADMIN_PASSWORD`:

| | `ADMIN_*` | `TECHNICAL_*` |
|---|---|---|
| Kiedy powstaje | tylko gdy w bazie nie ma żadnego admina | zawsze, niezależnie od pozostałych kont |
| Hasło po starcie | zostaje takie, jak ustawione w panelu | **nadpisywane wartością z `.env` przy każdym starcie** |
| Usuwanie / dezaktywacja | zwykłe konto, można skasować | zablokowane w API i w panelu |
| Zmiana roli | dowolna | musi zostać ADMIN |

### Jak odzyskać dostęp

1. Wpisz nowe hasło w `TECHNICAL_PASSWORD` w `deploy/prod/.env`.
2. `cd deploy/prod && docker compose up -d backend` (przebudowa niepotrzebna — to sama zmienna).
3. Zaloguj się adresem z `TECHNICAL_EMAIL` i tym hasłem, po czym napraw pozostałe konta.

Restart unieważnia wcześniejsze sesje tego konta, więc rotacja hasła wyrzuca z portalu
każdego, kto zdążył się nim zalogować.

Konsekwencje, o których warto wiedzieć:

- Hasło konta technicznego leży jawnie w `.env` na serwerze. Kto czyta ten plik, ma
  admina — ale ma też `SECRET_KEY`, więc i tak miałby wszystko.
- Zmiana hasła tego konta w panelu **nie przetrwa restartu** backendu. Do rotacji
  służy `.env`, nie panel.
- Konto jest widoczne na liście użytkowników z etykietą „Techniczne" — celowo, żeby
  nikt nie szukał, skąd wziął się dodatkowy administrator.

## 4. Reverse proxy / DNS

Routing (niezależnie od wariantu) — vhost domeny frontu:

- `https://aukcje.przyklad.pl/`         → `frontend:4901`
- `https://aukcje.przyklad.pl/api/...`  → `backend:4900`
- `https://aukcje.przyklad.pl/uploads/` → `backend:4900` (zdjęcia / logo)

Skieruj rekord A domeny na IP serwera. Pliki gotowej konfiguracji:
- **Caddy** (wariant A): [Caddyfile](prod/Caddyfile) — używany automatycznie.
- **nginx** (wariant B): [nginx.conf.example](prod/nginx.conf.example).

## 5. Backup

Baza danych:

```bash
docker compose -f deploy/prod/docker-compose.yml exec postgres \
  pg_dump -U aukcje aukcje > backup.sql
```

Pliki (galeria zdjęć, logo) leżą na wolumenie `uploads_data` (montowany w
backendzie jako `/app/storage`). Backupuj ten wolumen razem z bazą — inaczej
przy odtwarzaniu bazy zdjęcia nie będą się zgadzać z rekordami.

## Wolumeny

- `postgres_data` — dane PostgreSQL.
- `uploads_data` — pliki uploadowane przez portal (`/app/storage`).
