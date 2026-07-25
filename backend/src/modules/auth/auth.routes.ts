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

export const authRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Logowanie — zwraca JWT + dane użytkownika (z limitem prób)
  app.post('/api/auth/login', {
    config: { rateLimit: { max: 10, timeWindow: '5 minutes' } },
  }, async (request, reply) => {
    const input = loginSchema.parse(request.body);
    const { payload, user } = await AuthService.login(input);
    const token = app.jwt.sign(payload as any);
    return reply.send({ token, user });
  });

  // Samodzielna rejestracja dealera
  app.post('/api/auth/register', async (request, reply) => {
    const input = registerDealerSchema.parse(request.body);
    const user = await AuthService.registerDealer(input);
    const token = app.jwt.sign({ id: user.id, email: user.email, role: user.role, fullName: user.fullName } as any);
    return reply.status(201).send({ token, user });
  });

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
