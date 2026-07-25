/**
 * Opis: Klucze API — dostęp programistyczny do API w imieniu wybranego użytkownika (dziedziczy rolę).
 * Pełny klucz zwracany tylko raz przy tworzeniu; w bazie przechowywany jest wyłącznie hash SHA-256.
 */
import { randomBytes, createHash } from 'crypto';
import { prisma } from '../../core/database/client.js';
import { NotFoundError } from '../../core/exceptions/ApiError.js';
import { API_KEY_PREFIX } from '../../core/middlewares/auth.js';

function sha256(v: string): string {
  return createHash('sha256').update(v).digest('hex');
}

const userSelect = { id: true, email: true, fullName: true, role: true } as const;

function publicKey(k: any) {
  return {
    id: k.id,
    name: k.name,
    prefix: k.prefix,
    isActive: k.isActive,
    lastUsedAt: k.lastUsedAt,
    createdAt: k.createdAt,
    user: k.user,
  };
}

export const ApiKeysService = {
  async list() {
    const keys = await prisma.apiKey.findMany({
      orderBy: { createdAt: 'desc' },
      include: { user: { select: userSelect } },
    });
    return keys.map(publicKey);
  },

  /** Tworzy klucz i zwraca go RAZ w pełnej postaci. */
  async create(name: string, userId: string, createdById: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundError('Nie znaleziono użytkownika dla klucza.');

    const raw = `${API_KEY_PREFIX}${randomBytes(24).toString('hex')}`;
    const prefix = `${raw.slice(0, 12)}…`;
    const created = await prisma.apiKey.create({
      data: { name, prefix, keyHash: sha256(raw), userId, createdById },
      include: { user: { select: userSelect } },
    });
    return { ...publicKey(created), key: raw };
  },

  async setActive(id: string, isActive: boolean) {
    const k = await prisma.apiKey.findUnique({ where: { id } });
    if (!k) throw new NotFoundError('Nie znaleziono klucza.');
    const updated = await prisma.apiKey.update({
      where: { id },
      data: { isActive },
      include: { user: { select: userSelect } },
    });
    return publicKey(updated);
  },

  async remove(id: string) {
    const k = await prisma.apiKey.findUnique({ where: { id } });
    if (!k) throw new NotFoundError('Nie znaleziono klucza.');
    await prisma.apiKey.delete({ where: { id } });
    return { ok: true };
  },
};
