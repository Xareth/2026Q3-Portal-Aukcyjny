/**
 * Opis: Tokeny do ustawienia hasła — zaproszenia (INVITE, 7 dni) i resety (RESET, 2 godziny).
 */
import { randomBytes } from 'crypto';
import { prisma } from '../../core/database/client.js';
import { BadRequestError } from '../../core/exceptions/ApiError.js';

const TTL_MS = { INVITE: 7 * 24 * 60 * 60 * 1000, RESET: 2 * 60 * 60 * 1000 };

export const TokenService = {
  /** Tworzy nowy token danego typu dla użytkownika (unieważnia poprzednie niewykorzystane). */
  async create(userId: string, type: 'INVITE' | 'RESET'): Promise<string> {
    // Usuń wcześniejsze niewykorzystane tokeny tego typu
    await prisma.passwordToken.deleteMany({ where: { userId, type, usedAt: null } });
    const token = randomBytes(32).toString('hex');
    await prisma.passwordToken.create({
      data: { token, type, userId, expiresAt: new Date(Date.now() + TTL_MS[type]) },
    });
    return token;
  },

  /** Zwraca kontekst tokenu do wyświetlenia na stronie ustawiania hasła (lub null). */
  async describe(token: string) {
    const rec = await prisma.passwordToken.findUnique({ where: { token }, include: { user: true } });
    if (!rec || rec.usedAt || rec.expiresAt < new Date()) return null;
    return { valid: true, type: rec.type, email: rec.user.email, fullName: rec.user.fullName };
  },

  /** Weryfikuje i "zużywa" token, ustawiając hasło. Zwraca userId. */
  async consumeAndSetPassword(token: string, hashedPassword: string): Promise<string> {
    const rec = await prisma.passwordToken.findUnique({ where: { token } });
    if (!rec) throw new BadRequestError('Nieprawidłowy link.');
    if (rec.usedAt) throw new BadRequestError('Ten link został już wykorzystany.');
    if (rec.expiresAt < new Date()) throw new BadRequestError('Link wygasł — poproś o nowy.');

    await prisma.$transaction([
      prisma.user.update({ where: { id: rec.userId }, data: { password: hashedPassword, isActive: true } }),
      prisma.passwordToken.update({ where: { id: rec.id }, data: { usedAt: new Date() } }),
    ]);
    return rec.userId;
  },
};
