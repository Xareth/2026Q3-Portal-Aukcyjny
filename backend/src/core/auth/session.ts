/**
 * Opis: Sesja użytkownika oparta o ciasteczko httpOnly.
 *
 * Token JWT nie jest dostępny dla JavaScriptu w przeglądarce — dzięki temu nawet
 * udany XSS nie pozwala go odczytać ani wynieść. Nagłówek `Authorization` pozostaje
 * obsługiwany dla kluczy API i integracji serwer-serwer.
 */
import type { FastifyReply } from 'fastify';

/** Nazwa ciasteczka z tokenem sesji. */
export const AUTH_COOKIE = 'portal_session';

const DOMYSLNY_TTL_S = 24 * 60 * 60;

/**
 * Czas życia sesji w sekundach — jedno źródło prawdy dla podpisu JWT i dla
 * Max-Age ciasteczka.
 *
 * Wartość z SESSION_TTL jest parsowana TUTAJ i przekazywana dalej jako liczba
 * sekund. Przekazywanie surowego stringa do `sign: { expiresIn }` było groźne:
 * format, którego nie rozumie parser @fastify/jwt, dawał token BEZ pola `exp`
 * (sesja bezterminowa), a ciasteczko i tak deklarowało 24 h. Format liczbowy
 * z kolei był interpretowany przez oba parsery inaczej (sekundy vs milisekundy).
 */
function parseTtl(raw: string | undefined): { seconds: number; ok: boolean } {
  if (!raw) return { seconds: DOMYSLNY_TTL_S, ok: true };
  const match = /^(\d+)\s*([smhd])$/.exec(raw.trim());
  if (!match) return { seconds: DOMYSLNY_TTL_S, ok: false };
  const mnoznik = { s: 1, m: 60, h: 60 * 60, d: 24 * 60 * 60 }[match[2]]!;
  const seconds = Number(match[1]) * mnoznik;
  if (!seconds || seconds < 60) return { seconds: DOMYSLNY_TTL_S, ok: false };
  return { seconds, ok: true };
}

const parsed = parseTtl(process.env.SESSION_TTL);

/** Czy SESSION_TTL dało się odczytać (do ostrzeżenia przy starcie). */
export const SESSION_TTL_POPRAWNY = parsed.ok;

/** Czas życia sesji w sekundach — używany i przez JWT, i przez ciasteczko. */
export const SESSION_TTL_S = parsed.seconds;

/** Czas życia w sekundach (na potrzeby Max-Age ciasteczka). */
export function sessionTtlSeconds(): number {
  return SESSION_TTL_S;
}

function baseOptions() {
  return {
    httpOnly: true,
    // W produkcji portal chodzi po HTTPS; w dev po http://localhost, gdzie
    // Secure zablokowałoby zapis ciasteczka.
    secure: process.env.NODE_ENV === 'production',
    // `lax`, nie `strict`: powiadomienia e-mail linkują wprost do aukcji
    // (core/email/templates.ts). Przy `strict` ciasteczko nie poleciałoby przy
    // wejściu z klienta pocztowego i dealer zobaczyłby ekran logowania mimo
    // ważnej sesji. `lax` wysyła je przy nawigacji GET najwyższego poziomu,
    // a nadal blokuje międzydomenowe POST-y — czyli to, co chroni przed CSRF.
    sameSite: 'lax' as const,
    path: '/',
  };
}

/** Ustawia ciasteczko sesji po poprawnym zalogowaniu. */
export function setAuthCookie(reply: FastifyReply, token: string) {
  reply.setCookie(AUTH_COOKIE, token, { ...baseOptions(), maxAge: sessionTtlSeconds() });
}

/** Kasuje ciasteczko sesji (wylogowanie). */
export function clearAuthCookie(reply: FastifyReply) {
  reply.clearCookie(AUTH_COOKIE, baseOptions());
}
