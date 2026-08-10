/**
 * Opis: Główny punkt wejściowy backendu portalu aukcyjnego (Fastify).
 * Konfiguruje CORS, JWT, multipart (upload zdjęć), serwowanie plików statycznych,
 * globalną obsługę błędów oraz dynamiczne ładowanie modułów.
 */
import 'dotenv/config';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import Fastify from 'fastify';
import { ZodError } from 'zod';
import jwt from '@fastify/jwt';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import rateLimit from '@fastify/rate-limit';
import { AUTH_COOKIE, SESSION_TTL_S, SESSION_TTL_POPRAWNY } from './core/auth/session.js';
import { safeContentType } from './core/utils/fileType.js';
import { Prisma } from '@prisma/client';
import { logger } from './core/logger/pino.js';
import { prisma } from './core/database/client.js';
import { hashPassword } from './core/auth/password.js';
import { ApiError } from './core/exceptions/ApiError.js';
import { registerModules } from './core/utils/moduleLoader.js';
import { reloadEmailConfig } from './core/email/mailer.js';
import { VehiclesService } from './modules/vehicles/vehicles.service.js';
import { DictionariesService } from './modules/dictionaries/dictionaries.service.js';
import { EquipmentService } from './modules/equipment/equipment.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// Sekret JWT — w produkcji wymagany. Cichy fallback na wartość z repozytorium
// pozwalałby podpisać dowolny token (także z rolą ADMIN), więc serwis nie wstaje.
const SECRET_KEY = process.env.SECRET_KEY;
if (IS_PRODUCTION && (!SECRET_KEY || SECRET_KEY.length < 32)) {
  logger.error('SECRET_KEY jest wymagany w produkcji i musi mieć min. 32 znaki. Wygeneruj: openssl rand -hex 64');
  process.exit(1);
}

// Liczba zaufanych warstw proxy przed backendem. `true` ufałoby KAŻDEMU hopowi:
// request.ip brałby wtedy wartość wprost z nagłówka X-Forwarded-For podanego przez
// klienta. Domyślnie jeden hop — tyle, ile jest w tym wdrożeniu (Caddy/nginx).
const TRUSTED_PROXY_HOPS = Number(process.env.TRUSTED_PROXY_HOPS ?? 1);

const app = Fastify({ logger: false, trustProxy: TRUSTED_PROXY_HOPS });

// Katalog na przesłane pliki (galerie)
const STORAGE_DIR = path.resolve(process.env.STORAGE_DIR || './storage');
const UPLOADS_DIR = path.join(STORAGE_DIR, 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// CORS: lista domen z CORS_ORIGINS (po przecinku). W produkcji brak listy jest
// błędem konfiguracji — odbijanie dowolnego Origin przy ciasteczku sesyjnym
// otwierałoby drogę do żądań z obcych domen.
const corsOrigins = process.env.CORS_ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean);
if (IS_PRODUCTION && (!corsOrigins || !corsOrigins.length)) {
  logger.error('CORS_ORIGINS jest wymagany w produkcji (np. https://aukcje.przyklad.pl).');
  process.exit(1);
}
await app.register(cors, {
  origin: corsOrigins && corsOrigins.length ? corsOrigins : true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  credentials: true, // token sesji jedzie w ciasteczku httpOnly
});

await app.register(cookie);

await app.register(jwt, {
  secret: SECRET_KEY || 'portal-aukcyjny-dev-secret',
  sign: { expiresIn: SESSION_TTL_S },
  // Token odczytywany z ciasteczka httpOnly; nagłówek Authorization nadal działa
  // (klucze API i integracje serwer-serwer).
  cookie: { cookieName: AUTH_COOKIE, signed: false },
});

/**
 * Rate-limit — aktywny tylko na trasach z config.rateLimit (logowanie, reset hasła,
 * rejestracja).
 *
 * Klucz to ADRES E-MAIL, a nie adres IP. Powód: nawet przy poprawnie ustawionym
 * trustProxy adres jest w praktyce tani do zmiany (pula IP, sieć mobilna), więc
 * limit per-IP nie powstrzymuje zgadywania hasła do konkretnego konta — atakujący
 * rozkłada próby na wiele adresów i limit nigdy nie zadziała. Limit per-konto
 * ogranicza dokładnie to, co trzeba: liczbę prób na jedno konto w oknie czasu,
 * niezależnie od tego, skąd nadchodzą.
 *
 * Świadomy kompromis: ktoś może celowo wyczerpać limit cudzego konta i opóźnić mu
 * logowanie o okno czasowe. To zwykłe spowolnienie, nie trwała blokada — i cena
 * znacznie niższa niż nieograniczone zgadywanie haseł.
 */
await app.register(rateLimit, {
  global: false,
  // Domyślnie limit działa w fazie `onRequest`, czyli PRZED sparsowaniem ciała —
  // `request.body` byłoby wtedy puste i klucz spadałby z powrotem na adres IP.
  hook: 'preHandler',
  keyGenerator(request) {
    const body = request.body as { email?: unknown } | undefined;
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    return email ? `konto:${email}` : `ip:${request.ip}`;
  },
});

await app.register(multipart, {
  limits: { fileSize: 25 * 1024 * 1024, files: 30 }, // 25 MB / plik, do 30 plików
});

// Serwowanie przesłanych plików pod /uploads/...
//
// Pliki pochodzą od użytkowników, więc serwujemy je defensywnie:
//   - nosniff        — przeglądarka nie zgaduje typu wbrew nagłówkowi,
//   - bezpieczny typ — wyprowadzony z rozszerzenia nadanego przez serwer,
//                      a to z kolei z rzeczywistej zawartości pliku,
//   - attachment     — wejście na URL pobiera plik zamiast go renderować.
//                      Nie przeszkadza to osadzaniu obrazów w <img>.
await app.register(fastifyStatic, {
  root: UPLOADS_DIR,
  prefix: '/uploads/',
  decorateReply: false,
  index: false,
  dotfiles: 'deny',
  setHeaders(res, filePath) {
    const typ = safeContentType(filePath);
    res.setHeader('Content-Type', typ);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // Rastrowe obrazy podajemy `inline` — są nieszkodliwe (typ pochodzi z rozszerzenia
    // nadanego przez serwer na podstawie zawartości), a `attachment` zamieniał
    // „otwórz zdjęcie w nowej karcie" w pobieranie pliku o nazwie UUID.
    // Wszystko inne — w tym SVG i dokumenty — nadal jako `attachment`, żeby wejście
    // na URL nigdy nie uruchomiło aktywnej treści na zaufanej domenie.
    const inline = typ.startsWith('image/') && typ !== 'image/svg+xml';
    res.setHeader('Content-Disposition', inline ? 'inline' : `attachment; filename="${path.basename(filePath)}"`);
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  },
});

/**
 * Kontrola dostępu do przesłanych plików.
 *
 * Galeria, dokumenty szkodowe i załączniki należą do ogłoszeń — także tych w
 * statusie szkicu — więc nie mogą być publiczne. Wymagamy ważnej sesji.
 * Wyjątkiem jest branding (logo, favicon), pokazywany na ekranie logowania,
 * zanim ktokolwiek się uwierzytelni.
 *
 * Świadomie sprawdzamy wyłącznie podpis tokenu, bez zapytania do bazy: jedna
 * strona ogłoszenia ładuje kilkanaście plików i odpytywanie bazy przy każdym
 * obrazku byłoby kosztowne. Dane wrażliwe chroni pełne verifyAuth na trasach API.
 */
const UPLOADS_WYMAGAJA_SESJI = process.env.UPLOADS_REQUIRE_AUTH !== 'false';

app.addHook('onRequest', async (request, reply) => {
  if (!UPLOADS_WYMAGAJA_SESJI) return;
  if (!request.url.startsWith('/uploads/')) return;
  if (request.url.startsWith('/uploads/branding/')) return;

  const naglowek = request.headers['x-api-key'];
  const authz = request.headers.authorization;
  const maKluczApi = typeof naglowek === 'string'
    || (typeof authz === 'string' && authz.startsWith('Bearer pak_'));
  if (maKluczApi) return; // klucze API weryfikuje verifyAuth na trasach API

  try {
    await (request as any).jwtVerify();
  } catch {
    return reply.status(401).send({ error: 'Wymagane zalogowanie.' });
  }
});

// Logowanie zapytań
app.addHook('onRequest', async (request) => {
  logger.debug({ method: request.method, url: request.url }, 'Zapytanie');
});

/**
 * Nagłówki bezpieczeństwa dla odpowiedzi API.
 *
 * Backend serwuje wyłącznie JSON i pliki (nigdy HTML aplikacji), więc polityka
 * jest maksymalnie restrykcyjna. Nagłówki dla dokumentów HTML ustawia frontend
 * — zob. frontend/next.config.ts.
 */
app.addHook('onSend', async (request, reply, payload) => {
  reply.header('X-Content-Type-Options', 'nosniff');
  reply.header('X-Frame-Options', 'DENY');
  reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  reply.header('Permissions-Policy', 'geolocation=(), microphone=(), camera=(), payment=()');
  reply.header('Cross-Origin-Resource-Policy', 'same-site');
  if (!request.url.startsWith('/uploads/')) {
    reply.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  }
  if (IS_PRODUCTION) {
    reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  return payload;
});

// Globalna obsługa błędów
app.setErrorHandler((error: any, request, reply) => {
  if (error instanceof ApiError) {
    logger.warn({ route: request.url, msg: error.message }, 'Błąd API');
    return reply.status(error.statusCode).send({ error: error.message });
  }

  if (error instanceof ZodError) {
    logger.warn({ route: request.url }, 'Błąd walidacji (Zod)');
    return reply.status(400).send({ error: 'Błąd walidacji danych', details: error.issues });
  }

  if (error.validation) {
    return reply.status(400).send({ error: 'Błąd walidacji', details: error.validation });
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      return reply.status(409).send({ error: 'Rekord o takich danych już istnieje.' });
    }
    if (error.code === 'P2025') {
      return reply.status(404).send({ error: 'Nie znaleziono rekordu.' });
    }
    logger.warn({ code: error.code, route: request.url }, 'Błąd Prisma');
    return reply.status(400).send({ error: 'Błąd operacji na bazie danych.' });
  }

  const statusCode = error.statusCode || 500;
  if (statusCode >= 500) {
    logger.error({ err: error, route: request.url }, 'Nieoczekiwany błąd serwera');
    return reply.status(500).send({ error: 'Wystąpił błąd wewnętrzny serwera.' });
  }
  logger.warn({ err: error, route: request.url }, `Błąd HTTP ${statusCode}`);
  return reply.status(statusCode).send({ error: error.message });
});

// Health-check
app.get('/api/health', async () => ({ status: 'ok', service: 'portal-aukcyjny', time: new Date().toISOString() }));

// Dynamiczne ładowanie modułów
await registerModules(app);

/** Tworzy pierwsze konto administratora z ADMIN_EMAIL/ADMIN_PASSWORD, jeśli brak admina. */
async function ensureBootstrapAdmin() {
  // Logowanie normalizuje e-mail do małych liter, więc konto musi powstać tak samo —
  // inaczej ADMIN_EMAIL zapisany z wielkiej litery byłby nie do zalogowania.
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return;
  const existing = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
  if (existing) return;
  await prisma.user.create({
    data: { email, password: await hashPassword(password), fullName: 'Administrator', role: 'ADMIN' },
  });
  logger.info(`Utworzono konto administratora (ADMIN_EMAIL): ${email}`);
}

/**
 * Zakłada i pilnuje konta technicznego (break-glass) z TECHNICAL_EMAIL/TECHNICAL_PASSWORD.
 *
 * Źródłem prawdy jest konfiguracja serwera, nie baza: przy każdym starcie konto
 * wraca do stanu „aktywny ADMIN, chroniony przed usunięciem", a hasło jest
 * ustawiane na wartość z `.env`. Dzięki temu odzyskanie dostępu do portalu, gdy
 * pozostałe konta administratorów zostaną skasowane albo hasła się pogubią,
 * sprowadza się do wpisania hasła w `.env` i restartu backendu.
 *
 * Bez obu zmiennych funkcja nic nie robi — konto techniczne jest opcjonalne.
 */
async function ensureTechnicalAccount() {
  const email = process.env.TECHNICAL_EMAIL?.trim().toLowerCase();
  const password = process.env.TECHNICAL_PASSWORD;
  if (!email || !password) return;
  if (password.length < 10) {
    logger.error('TECHNICAL_PASSWORD ma mniej niż 10 znaków — konto techniczne NIE zostało założone.');
    return;
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (!existing) {
    await prisma.user.create({
      data: {
        email,
        password: await hashPassword(password),
        fullName: 'Konto techniczne',
        role: 'ADMIN',
        isActive: true,
        isProtected: true,
      },
    });
    logger.warn(`Założono konto techniczne (TECHNICAL_EMAIL): ${email}`);
    return;
  }

  // Hasło ustawiamy przy każdym starcie, więc zmiana zrobiona w panelu zostanie
  // nadpisana. To celowe: konto ma być zawsze osiągalne hasłem z `.env`.
  await prisma.user.update({
    where: { id: existing.id },
    data: {
      password: await hashPassword(password),
      role: 'ADMIN',
      isActive: true,
      isProtected: true,
      // Nadpisanie hasła musi unieważnić stare sesje — inaczej ktoś, kto zdążył
      // się zalogować poprzednim, zostaje w środku mimo rotacji.
      sessionEpoch: { increment: 1 },
    },
  });
  logger.info(`Konto techniczne gotowe: ${email} (hasło zsynchronizowane z TECHNICAL_PASSWORD)`);
}

export { app };

const start = async () => {
  if (process.env.NODE_ENV === 'test') return;
  try {
    if (!SESSION_TTL_POPRAWNY) {
      logger.warn('SESSION_TTL ma nieobsługiwany format (oczekiwane np. 30m / 12h / 7d) — użyto domyślnych 24h.');
    }
    await ensureBootstrapAdmin();
    await ensureTechnicalAccount();
    await VehiclesService.ensureSeed();
    await DictionariesService.ensureSeed();
    await EquipmentService.ensureSeed();
    await reloadEmailConfig();
    const port = process.env.FASTIFY_PORT ? parseInt(process.env.FASTIFY_PORT) : 4900;
    await app.listen({ port, host: '0.0.0.0' });
    logger.info(`🚗 Portal aukcyjny — backend nasłuchuje na http://localhost:${port}`);
  } catch (err) {
    logger.error(err);
    process.exit(1);
  }
};

start();
