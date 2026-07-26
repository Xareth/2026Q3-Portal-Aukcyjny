/**
 * Opis: Wnioski o rejestrację dealera. Wnioskujący składa wniosek (publicznie),
 * admin dostaje e-mail + powiadomienie i akceptuje (tworzy konto + zaproszenie)
 * lub odrzuca. Kwoty/konta powstają dopiero po akceptacji.
 */
import { prisma } from '../../core/database/client.js';
import { ConflictError, NotFoundError, BadRequestError } from '../../core/exceptions/ApiError.js';
import { sendMailAsync } from '../../core/email/mailer.js';
import { registrationRequestAdminEmail, registrationRejectedEmail } from '../../core/email/templates.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { UsersService } from '../users/users.service.js';
import type { SubmitRegistrationInput } from './registration.schemas.js';

async function adminUsers() {
  return prisma.user.findMany({
    where: { role: 'ADMIN', isActive: true },
    select: { id: true, email: true, fullName: true },
  });
}

export const RegistrationService = {
  /** Publiczny wniosek o rejestrację. */
  async submit(input: SubmitRegistrationInput) {
    const email = input.email.toLowerCase().trim();
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new ConflictError('Konto z tym adresem e-mail już istnieje. Zaloguj się lub zresetuj hasło.');
    }
    const pending = await prisma.registrationRequest.findFirst({ where: { email, status: 'PENDING' } });
    if (pending) {
      throw new ConflictError('Wniosek z tym adresem e-mail już oczekuje na rozpatrzenie.');
    }

    const req = await prisma.registrationRequest.create({
      data: {
        email,
        fullName: input.fullName.trim(),
        companyName: input.companyName ?? null,
        nip: input.nip ?? null,
        phone: input.phone ?? null,
        message: input.message ?? null,
      },
    });

    // Powiadom administratorów: e-mail + powiadomienie w aplikacji.
    try {
      const admins = await adminUsers();
      for (const a of admins) {
        if (a.email) sendMailAsync({ to: a.email, ...registrationRequestAdminEmail(req) });
      }
      await NotificationsService.notifyMany(admins.map((a) => a.id), {
        type: 'REGISTRATION_REQUEST',
        title: 'Nowy wniosek o rejestrację',
        body: `${req.fullName}${req.companyName ? ' — ' + req.companyName : ''} (${req.email})`,
      });
    } catch {
      /* powiadomienia pomocnicze */
    }

    return { ok: true };
  },

  /** Lista wniosków dla admina (opcjonalny filtr statusu). */
  async list(status?: string) {
    return prisma.registrationRequest.findMany({
      where: status ? { status: status as any } : undefined,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });
  },

  async pendingCount() {
    return { count: await prisma.registrationRequest.count({ where: { status: 'PENDING' } }) };
  },

  /** Akceptacja — tworzy konto DEALER + wysyła zaproszenie (link „ustaw hasło"). */
  async approve(id: string, reviewerId: string) {
    const req = await prisma.registrationRequest.findUnique({ where: { id } });
    if (!req) throw new NotFoundError('Nie znaleziono wniosku.');
    if (req.status !== 'PENDING') throw new BadRequestError('Wniosek został już rozpatrzony.');
    const existingUser = await prisma.user.findUnique({ where: { email: req.email } });
    if (existingUser) throw new ConflictError('Użytkownik z tym adresem e-mail już istnieje.');

    const created: any = await UsersService.create({
      email: req.email,
      fullName: req.fullName,
      role: 'DEALER',
      companyName: req.companyName ?? undefined,
      nip: req.nip ?? undefined,
      phone: req.phone ?? undefined,
      sendInvite: true,
    } as any);

    await prisma.registrationRequest.update({
      where: { id },
      data: { status: 'APPROVED', reviewedById: reviewerId, reviewedAt: new Date(), createdUserId: created.id },
    });

    return { ok: true, user: created, invite: created.invite ?? null };
  },

  /** Odrzucenie — oznacza wniosek i (opcjonalnie) informuje wnioskującego. */
  async reject(id: string, reviewerId: string, note?: string) {
    const req = await prisma.registrationRequest.findUnique({ where: { id } });
    if (!req) throw new NotFoundError('Nie znaleziono wniosku.');
    if (req.status !== 'PENDING') throw new BadRequestError('Wniosek został już rozpatrzony.');
    const updated = await prisma.registrationRequest.update({
      where: { id },
      data: { status: 'REJECTED', reviewedById: reviewerId, reviewedAt: new Date(), note: note ?? null },
    });
    if (req.email) sendMailAsync({ to: req.email, ...registrationRejectedEmail(req.fullName, note) });
    return { ok: true, request: updated };
  },
};
