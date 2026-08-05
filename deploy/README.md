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

## 3. Reverse proxy / DNS

Routing (niezależnie od wariantu) — vhost domeny frontu:

- `https://aukcje.przyklad.pl/`         → `frontend:4901`
- `https://aukcje.przyklad.pl/api/...`  → `backend:4900`
- `https://aukcje.przyklad.pl/uploads/` → `backend:4900` (zdjęcia / logo)

Skieruj rekord A domeny na IP serwera. Pliki gotowej konfiguracji:
- **Caddy** (wariant A): [Caddyfile](prod/Caddyfile) — używany automatycznie.
- **nginx** (wariant B): [nginx.conf.example](prod/nginx.conf.example).

## 4. Backup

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
