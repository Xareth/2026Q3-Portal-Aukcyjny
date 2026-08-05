/**
 * Opis: Middleware uwierzytelniania (JWT) i autoryzacji rolowej dla portalu aukcyjnego.
 * Użycie: rejestrowane jako `preHandler` w trasach modułów.
 *   - verifyAuth      — wymaga poprawnego JWT, dokleja request.authUser
 *   - requireRole(...) — wymaga jednej z podanych ról
 *   - requireImporter — skrót: ADMIN lub IMPORTER_EDITOR
 *   - requireAdmin    — skrót: tylko ADMIN
 */
import type { FastifyRequest, FastifyReply } from 'fastify';
import type { Role } from '@prisma/client';
import { createHash } from 'crypto';
import { prisma } from '../database/client.js';
import { UnauthorizedError, ForbiddenError } from '../exceptions/ApiError.js';

export interface AuthUser {
  id: string;
  email: string;
  role: Role;
  fullName: string;
  /** Pokolenie sesji z chwili wydania tokenu — patrz User.sessionEpoch. */
  sessionEpoch?: number;
  viaApiKey?: boolean;
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthUser;
  }
}

export const API_KEY_PREFIX = 'pak_';

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Uwierzytelnia po kluczu API (Bearer pak_… lub nagłówek x-api-key). Zwraca true jeśli obsłużono. */
async function tryApiKey(request: FastifyRequest): Promise<boolean> {
  const header = request.headers['x-api-key'];
  const authz = request.headers.authorization;
  const bearer = authz && authz.startsWith('Bearer ') ? authz.slice(7) : undefined;
  const raw = (typeof header === 'string' && header) || (bearer && bearer.startsWith(API_KEY_PREFIX) ? bearer : undefined);
  if (!raw || !raw.startsWith(API_KEY_PREFIX)) return false;

  const rec = await prisma.apiKey.findUnique({ where: { keyHash: sha256(raw) }, include: { user: true } });
  if (!rec || !rec.isActive || !rec.user || !rec.user.isActive) {
    throw new UnauthorizedError('Nieprawidłowy lub nieaktywny klucz API.');
  }
  request.authUser = {
    id: rec.user.id,
    email: rec.user.email,
    role: rec.user.role,
    fullName: rec.user.fullName,
    viaApiKey: true,
  };
  // Aktualizacja lastUsedAt bez blokowania
  prisma.apiKey.update({ where: { id: rec.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  return true;
}

/** Weryfikuje JWT lub klucz API i dokleja request.authUser. */
export const verifyAuth = async (request: FastifyRequest, _reply: FastifyReply) => {
  if (await tryApiKey(request)) return;

  try {
    await (request as any).jwtVerify();
  } catch {
    throw new UnauthorizedError('Wymagane zalogowanie.');
  }

  const payload = (request as any).user as AuthUser | undefined;
  if (!payload || !payload.id || !payload.role) {
    throw new UnauthorizedError('Nieprawidłowy token.');
  }

  // Rola i status konta czytane z bazy, nie z tokenu. Token żyje do 24 h, więc
  // bez tego dezaktywacja konta i odebranie uprawnień działałyby dopiero po jego
  // wygaśnięciu — zwolniony pracownik zachowywałby dostęp przez cały dzień.
  const user = await prisma.user.findUnique({
    where: { id: payload.id },
    select: { id: true, email: true, role: true, fullName: true, isActive: true, sessionEpoch: true },
  });
  if (!user) throw new UnauthorizedError('Konto nie istnieje.');
  if (!user.isActive) throw new UnauthorizedError('Konto jest nieaktywne.');
  // Token wydany przed wylogowaniem lub zmianą hasła jest już nieważny.
  if ((payload.sessionEpoch ?? 0) !== user.sessionEpoch) {
    throw new UnauthorizedError('Sesja została zakończona. Zaloguj się ponownie.');
  }

  request.authUser = {
    id: user.id,
    email: user.email,
    role: user.role,
    fullName: user.fullName,
  };
};

/** Wymaga, aby zalogowany użytkownik miał jedną z podanych ról. */
export const requireRole = (...roles: Role[]) => {
  return async (request: FastifyRequest, _reply: FastifyReply) => {
    if (!request.authUser) {
      throw new UnauthorizedError('Wymagane zalogowanie.');
    }
    if (!roles.includes(request.authUser.role)) {
      throw new ForbiddenError(`Brak uprawnień. Wymagana rola: ${roles.join(' / ')}.`);
    }
  };
};

/** Skrót: strona importera (ADMIN lub IMPORTER_EDITOR). */
export const requireImporter = requireRole('ADMIN', 'IMPORTER_EDITOR');

/** Skrót: tylko ADMIN. */
export const requireAdmin = requireRole('ADMIN');

/** Skrót: tylko DEALER. */
export const requireDealer = requireRole('DEALER');
