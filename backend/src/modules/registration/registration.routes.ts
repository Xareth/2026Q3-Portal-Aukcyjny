/**
 * Opis: Trasy wniosków o rejestrację. Składanie publiczne (rate-limit),
 * zarządzanie tylko dla administratora.
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { RegistrationService } from './registration.service.js';
import { submitRegistrationSchema, rejectSchema } from './registration.schemas.js';
import { verifyAuth, requireAdmin } from '../../core/middlewares/auth.js';
import { BadRequestError } from '../../core/exceptions/ApiError.js';

export const registrationRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Publiczny wniosek o rejestrację (z limitem)
  app.post('/api/registration-requests', {
    config: { rateLimit: { max: 5, timeWindow: '15 minutes' } },
  }, async (request, reply) => {
    const input = submitRegistrationSchema.parse(request.body);
    return reply.status(201).send(await RegistrationService.submit(input));
  });

  // Admin: lista wniosków
  app.get('/api/registration-requests', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const { status } = request.query as { status?: string };
    // jw. — surowy string szedł do Prismy jako enum
    if (status && !['PENDING', 'APPROVED', 'REJECTED'].includes(status)) {
      throw new BadRequestError('Nieznany status wniosku.');
    }
    return RegistrationService.list(status);
  });

  // Admin: liczba oczekujących (do odznaki)
  app.get('/api/registration-requests/count', { preHandler: [verifyAuth, requireAdmin] }, async () => {
    return RegistrationService.pendingCount();
  });

  // Admin: akceptacja (tworzy konto + zaproszenie)
  app.post('/api/registration-requests/:id/approve', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const { id } = request.params as { id: string };
    return RegistrationService.approve(id, request.authUser!.id);
  });

  // Admin: odrzucenie
  app.post('/api/registration-requests/:id/reject', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const { id } = request.params as { id: string };
    const { note } = rejectSchema.parse((request.body as any) ?? {});
    return RegistrationService.reject(id, request.authUser!.id, note ?? undefined);
  });
};
