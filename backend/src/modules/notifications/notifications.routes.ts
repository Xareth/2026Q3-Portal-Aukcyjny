/**
 * Opis: Trasy powiadomień (każdy zalogowany) oraz historii aukcji (importer).
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { NotificationsService } from './notifications.service.js';
import { EventsService } from './events.service.js';
import { verifyAuth, requireImporter } from '../../core/middlewares/auth.js';

export const notificationsRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Lista powiadomień bieżącego użytkownika + licznik nieprzeczytanych
  app.get('/api/notifications', { preHandler: [verifyAuth] }, async (request) => {
    const { limit } = request.query as { limit?: string };
    // parseInt('-1') dawał ujemne `take`, a Prisma zwracała wtedy NAJSTARSZE
    // powiadomienia zamiast najnowszych.
    const parsed = limit ? parseInt(limit, 10) : 30;
    const bezpieczny = Number.isFinite(parsed) ? Math.min(Math.max(parsed, 1), 100) : 30;
    return NotificationsService.list(request.authUser!.id, bezpieczny);
  });

  // Oznacz pojedyncze jako przeczytane
  app.post('/api/notifications/:id/read', { preHandler: [verifyAuth] }, async (request) => {
    const { id } = request.params as { id: string };
    return NotificationsService.markRead(request.authUser!.id, id);
  });

  // Oznacz wszystkie jako przeczytane
  app.post('/api/notifications/read-all', { preHandler: [verifyAuth] }, async (request) => {
    return NotificationsService.markAllRead(request.authUser!.id);
  });

  // Historia (oś czasu) aukcji — tylko importer (pełna, z ofertami)
  app.get('/api/auctions/:id/history', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return EventsService.listForAuction(id);
  });

  // Historia publiczna (dla dealera) — bez pojedynczych ofert
  app.get('/api/auctions/:id/public-history', { preHandler: [verifyAuth] }, async (request) => {
    const { id } = request.params as { id: string };
    return EventsService.listForAuctionPublic(id);
  });
};
