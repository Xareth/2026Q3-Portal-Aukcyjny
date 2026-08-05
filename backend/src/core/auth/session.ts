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

/** Czas życia sesji — krótszy niż dawne 7 dni; konfigurowalny przez SESSION_TTL. */
export const SESSION_TTL = process.env.SESSION_TTL || '24h';

/** Czas życia w sekundach (na potrzeby Max-Age ciasteczka). */
export function sessionTtlSeconds(): number {
  const match = /^(\d+)\s*([smhd])$/.exec(SESSION_TTL.trim());
  if (!match) return 24 * 60 * 60;
  const value = Number(match[1]);
  const unit = match[2];
  const multiplier = { s: 1, m: 60, h: 60 * 60, d: 24 * 60 * 60 }[unit] ?? 3600;
  return value * multiplier;
}

function baseOptions() {
  return {
    httpOnly: true,
    // W produkcji portal chodzi po HTTPS; w dev po http://localhost, gdzie
    // Secure zablokowałoby zapis ciasteczka.
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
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
