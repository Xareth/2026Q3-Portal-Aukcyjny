/**
 * Opis: Trasy uwierzytelniania: logowanie, rejestracja dealera, profil, zmiana hasła.
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { AuthService } from './auth.service.js';
import {
  loginSchema, registerDealerSchema, changePasswordSchema,
  forgotPasswordSchema, setPasswordSchema, updateProfileSchema,
} from './auth.schemas.js';
import { verifyAuth } from '../../core/middlewares/auth.js';
import { setAuthCookie, clearAuthCookie } from '../../core/auth/session.js';

export const authRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Logowanie — token trafia do ciasteczka httpOnly, nie do odpowiedzi (z limitem prób)
  app.post('/api/auth/login', {
    config: { rateLimit: { max: 10, timeWindow: '5 minutes' } },
  }, async (request, reply) => {
    const input = loginSchema.parse(request.body);
    const { payload, user } = await AuthService.login(input);
    const token = app.jwt.sign(payload as any);
    setAuthCookie(reply, token);
    return reply.send({ user });
  });

  // Wylogowanie — kasuje ciasteczko ORAZ unieważnia wydane tokeny.
  // Samo skasowanie ciasteczka usuwałoby je tylko z tej przeglądarki; token, który
  // ktoś zdążył przechwycić, działałby dalej aż do wygaśnięcia.
  app.post('/api/auth/logout', async (request, reply) => {
    try {
      await (request as any).jwtVerify();
      const payload = (request as any).user as { id?: string } | undefined;
      if (payload?.id) await AuthService.endSessions(payload.id);
    } catch {
      // brak ważnej sesji — i tak kasujemy ciasteczko
    }
    clearAuthCookie(reply);
    return reply.send({ ok: true });
  });

  // (Samodzielna rejestracja odbywa się teraz przez wniosek — moduł „registration",
  //  POST /api/registration-requests — wymaga akceptacji administratora.)

  // Prośba o reset hasła (publiczne, z limitem)
  app.post('/api/auth/forgot-password', {
    config: { rateLimit: { max: 5, timeWindow: '15 minutes' } },
  }, async (request) => {
    const { email } = forgotPasswordSchema.parse(request.body);
    return AuthService.forgotPassword(email);
  });

  // Ustawienie hasła na podstawie tokenu (zaproszenie lub reset)
  app.post('/api/auth/set-password', async (request) => {
    const { token, newPassword } = setPasswordSchema.parse(request.body);
    return AuthService.setPassword(token, newPassword);
  });

  // Walidacja/kontekst tokenu (do strony ustawiania hasła)
  app.get('/api/auth/token/:token', async (request) => {
    const { token } = request.params as { token: string };
    return AuthService.validateToken(token);
  });

  // Profil zalogowanego użytkownika
  app.get('/api/auth/me', { preHandler: [verifyAuth] }, async (request) => {
    return AuthService.me(request.authUser!.id);
  });

  // Edycja własnego profilu
  app.patch('/api/auth/profile', { preHandler: [verifyAuth] }, async (request) => {
    const input = updateProfileSchema.parse(request.body);
    return AuthService.updateProfile(request.authUser!.id, input);
  });

  // Zmiana hasła
  app.post('/api/auth/change-password', { preHandler: [verifyAuth] }, async (request) => {
    const input = changePasswordSchema.parse(request.body);
    return AuthService.changePassword(request.authUser!.id, input);
  });
};
