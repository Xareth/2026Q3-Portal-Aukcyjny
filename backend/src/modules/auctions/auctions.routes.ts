/**
 * Opis: Trasy aukcji. Zarządzanie i rozstrzyganie dla importera; przeglądanie dla dealera.
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { AuctionsService } from './auctions.service.js';
import { createAuctionSchema, updateAuctionSchema, awardSchema } from './auctions.schemas.js';
import { verifyAuth, requireImporter, requireDealer } from '../../core/middlewares/auth.js';

export const auctionsRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // ── Dealer: aktywne aukcje (musi być przed :id, ale ścieżki są rozłączne)
  app.get('/api/auctions/live', { preHandler: [verifyAuth, requireDealer] }, async (request) => {
    return AuctionsService.liveForDealer(request.authUser!.id);
  });

  app.get('/api/auctions/:id/view', { preHandler: [verifyAuth, requireDealer] }, async (request) => {
    const { id } = request.params as { id: string };
    return AuctionsService.getForDealer(id, request.authUser!.id);
  });

  // ── Importer: lista i szczegóły
  app.get('/api/auctions', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { status } = request.query as { status?: string };
    return AuctionsService.listForImporter(status);
  });

  app.get('/api/auctions/:id', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return AuctionsService.getForImporter(id);
  });

  // ── Importer: zarządzanie
  app.post('/api/auctions', { preHandler: [verifyAuth, requireImporter] }, async (request, reply) => {
    const input = createAuctionSchema.parse(request.body);
    return reply.status(201).send(await AuctionsService.create(input));
  });

  app.patch('/api/auctions/:id', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return AuctionsService.update(id, updateAuctionSchema.parse(request.body));
  });

  app.post('/api/auctions/:id/start', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return AuctionsService.start(id);
  });

  app.post('/api/auctions/:id/cancel', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return AuctionsService.cancel(id);
  });

  app.post('/api/auctions/:id/relist', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return AuctionsService.relist(id);
  });

  app.post('/api/auctions/:id/award', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    const { bidId } = awardSchema.parse(request.body);
    return AuctionsService.award(id, bidId, request.authUser!.id);
  });
};
