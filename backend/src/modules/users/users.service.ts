/**
 * Opis: Zarządzanie użytkownikami (administrator). Tworzenie kont importera i dealerów, role, aktywacja.
 */
import { randomBytes } from 'crypto';
import { prisma } from '../../core/database/client.js';
import { hashPassword } from '../../core/auth/password.js';
import { ConflictError, NotFoundError, BadRequestError } from '../../core/exceptions/ApiError.js';
import { publicUser } from '../auth/auth.service.js';
import { TokenService } from '../auth/token.service.js';
import { sendMail } from '../../core/email/mailer.js';
import { inviteEmail } from '../../core/email/templates.js';
import type { CreateUserInput, UpdateUserInput } from './users.schemas.js';

function inviteLink(token: string): string {
  const base = (process.env.FRONTEND_URL || 'http://localhost:4901').replace(/\/$/, '');
  return `${base}/ustaw-haslo?token=${token}`;
}

/** Tworzy token INVITE, wysyła e-mail i zwraca link + informację czy wysłano. */
async function issueInvite(userId: string, fullName: string, email: string) {
  const token = await TokenService.create(userId, 'INVITE');
  const mail = inviteEmail(fullName, token);
  const emailed = await sendMail({ to: email, ...mail });
  return { link: inviteLink(token), emailed };
}

export const UsersService = {
  async list(role?: string) {
    const users = await prisma.user.findMany({
      where: role ? { role: role as any } : undefined,
      orderBy: { createdAt: 'desc' },
    });
    return users.map(publicUser);
  },

  async get(id: string) {
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundError('Nie znaleziono użytkownika.');
    return publicUser(user);
  },

  async create(input: CreateUserInput) {
    const exists = await prisma.user.findUnique({ where: { email: input.email } });
    if (exists) throw new ConflictError('Użytkownik o tym adresie e-mail już istnieje.');

    // Tryb zaproszenia: brak hasła lub jawny sendInvite → losowe hasło + link „ustaw hasło".
    const useInvite = input.sendInvite || !input.password;
    const rawPassword = input.password ?? randomBytes(24).toString('hex');

    const user = await prisma.user.create({
      data: {
        email: input.email,
        password: await hashPassword(rawPassword),
        fullName: input.fullName,
        role: input.role,
        companyName: input.companyName,
        nip: input.nip,
        phone: input.phone,
        isActive: input.isActive ?? true,
      },
    });

    const result: any = publicUser(user);
    if (useInvite) {
      result.invite = await issueInvite(user.id, user.fullName, user.email);
    }
    return result;
  },

  /** Ponowne wysłanie zaproszenia (nowy link „ustaw hasło"). */
  async resendInvite(id: string) {
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundError('Nie znaleziono użytkownika.');
    return issueInvite(user.id, user.fullName, user.email);
  },

  async update(id: string, input: UpdateUserInput) {
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundError('Nie znaleziono użytkownika.');

    // Konto techniczne ma pozostać aktywnym adminem pod znanym adresem — inaczej
    // przestaje być drogą odzyskania dostępu, a o tym, że przestało, nikt się nie dowie
    // do momentu, w którym będzie potrzebne.
    if (user.isProtected) {
      if (input.isActive === false) throw new BadRequestError('Konta technicznego nie można dezaktywować.');
      if (input.role !== undefined && input.role !== 'ADMIN') {
        throw new BadRequestError('Konto techniczne musi zachować rolę ADMIN.');
      }
      // Adresu nie sprawdzamy — updateUserSchema w ogóle nie pozwala zmienić e-maila.
    }

    // Portal bez aktywnego administratora nie da się już odzyskać przez interfejs:
    // nie ma komu przywrócić roli ani odblokować konta.
    const odbieraAdmina = user.role === 'ADMIN'
      && ((input.role !== undefined && input.role !== 'ADMIN') || input.isActive === false);
    if (odbieraAdmina) {
      const innych = await prisma.user.count({
        where: { role: 'ADMIN', isActive: true, id: { not: id } },
      });
      if (innych === 0) {
        throw new BadRequestError('To jedyne aktywne konto administratora — najpierw nadaj rolę administratora komuś innemu.');
      }
    }

    const updated = await prisma.user.update({ where: { id }, data: input });
    return publicUser(updated);
  },

  async resetPassword(id: string, newPassword: string) {
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundError('Nie znaleziono użytkownika.');
    await prisma.user.update({ where: { id }, data: { password: await hashPassword(newPassword) } });
    return { ok: true };
  },

  async remove(id: string, currentUserId: string) {
    if (id === currentUserId) throw new BadRequestError('Nie możesz usunąć własnego konta.');
    const user = await prisma.user.findUnique({ where: { id }, include: { bids: true } });
    if (!user) throw new NotFoundError('Nie znaleziono użytkownika.');
    if (user.isProtected) {
      throw new BadRequestError('To konto techniczne — nie można go usunąć. Służy do odzyskania dostępu do portalu.');
    }
    // Jeśli dealer ma oferty — dezaktywujemy zamiast twardo usuwać (spójność historii aukcji).
    if (user.bids.length > 0) {
      await prisma.user.update({ where: { id }, data: { isActive: false } });
      return { ok: true, deactivated: true };
    }
    await prisma.user.delete({ where: { id } });
    return { ok: true, deleted: true };
  },
};
