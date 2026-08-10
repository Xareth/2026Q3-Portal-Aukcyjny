/**
 * Opis: Logika uwierzytelniania — logowanie, rejestracja dealera, zmiana hasła.
 */
import { prisma } from '../../core/database/client.js';
import { hashPassword, verifyPassword } from '../../core/auth/password.js';
import {
  UnauthorizedError,
  ForbiddenError,
  ConflictError,
  BadRequestError,
} from '../../core/exceptions/ApiError.js';
import type { AuthUser } from '../../core/middlewares/auth.js';
import type { LoginInput, RegisterDealerInput, ChangePasswordInput } from './auth.schemas.js';
import { TokenService } from './token.service.js';
import { sendMail } from '../../core/email/mailer.js';
import { resetEmail } from '../../core/email/templates.js';

/** Publiczny widok użytkownika (bez hasła). */
export function publicUser(u: any) {
  return {
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    role: u.role,
    isActive: u.isActive,
    isProtected: u.isProtected ?? false,
    companyName: u.companyName,
    nip: u.nip,
    phone: u.phone,
    createdAt: u.createdAt,
  };
}

export const AuthService = {
  async login(input: LoginInput) {
    const user = await prisma.user.findUnique({ where: { email: input.email } });
    if (!user) throw new UnauthorizedError('Nieprawidłowy e-mail lub hasło.');

    const ok = await verifyPassword(input.password, user.password);
    if (!ok) throw new UnauthorizedError('Nieprawidłowy e-mail lub hasło.');

    if (!user.isActive) throw new ForbiddenError('Konto jest nieaktywne. Skontaktuj się z administratorem.');

    const payload: AuthUser = {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
      sessionEpoch: user.sessionEpoch,
    };
    return { payload, user: publicUser(user) };
  },

  async registerDealer(input: RegisterDealerInput) {
    const exists = await prisma.user.findUnique({ where: { email: input.email } });
    if (exists) throw new ConflictError('Użytkownik o tym adresie e-mail już istnieje.');

    const user = await prisma.user.create({
      data: {
        email: input.email,
        password: await hashPassword(input.password),
        fullName: input.fullName,
        role: 'DEALER',
        companyName: input.companyName,
        nip: input.nip,
        phone: input.phone,
        isActive: true,
      },
    });
    return publicUser(user);
  },

  async me(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedError('Sesja wygasła.');
    return publicUser(user);
  },

  /** Edycja własnego profilu (bez zmiany roli/e-maila/statusu). */
  async updateProfile(userId: string, input: { fullName?: string; phone?: string | null; companyName?: string | null; nip?: string | null }) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedError('Sesja wygasła.');
    const updated = await prisma.user.update({ where: { id: userId }, data: input });
    return publicUser(updated);
  },

  async changePassword(userId: string, input: ChangePasswordInput) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedError('Sesja wygasła.');

    const ok = await verifyPassword(input.currentPassword, user.password);
    if (!ok) throw new BadRequestError('Aktualne hasło jest nieprawidłowe.');

    // Zmiana hasła kończy wszystkie sesje — również te otwarte na innych urządzeniach.
    await prisma.user.update({
      where: { id: userId },
      data: { password: await hashPassword(input.newPassword), sessionEpoch: { increment: 1 } },
    });
    return { ok: true };
  },

  /** Prośba o reset hasła. Zawsze zwraca ok (bez ujawniania czy konto istnieje). */
  async forgotPassword(email: string) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (user && user.isActive) {
      const token = await TokenService.create(user.id, 'RESET');
      const mail = resetEmail(user.fullName, token);
      await sendMail({ to: user.email, ...mail });
    }
    return { ok: true };
  },

  /** Ustawienie hasła na podstawie tokenu (zaproszenie lub reset). */
  async setPassword(token: string, newPassword: string) {
    const hashed = await hashPassword(newPassword);
    await TokenService.consumeAndSetPassword(token, hashed);
    return { ok: true };
  },

  /** Kontekst tokenu dla strony ustawiania hasła. */
  async validateToken(token: string) {
    const info = await TokenService.describe(token);
    return info || { valid: false };
  },

  /** Kończy wszystkie sesje użytkownika — podbicie pokolenia unieważnia wydane tokeny. */
  async endSessions(userId: string) {
    await prisma.user.update({ where: { id: userId }, data: { sessionEpoch: { increment: 1 } } });
    return { ok: true };
  },
};