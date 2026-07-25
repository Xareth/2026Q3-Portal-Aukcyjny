/**
 * Opis: Trasy ofert. Dealer składa oferty i przegląda swoje uczestnictwo.
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { BidsService } from './bids.service.js';
import { placeBidSchema } from './bids.schemas.js';
import { verifyAuth, requireDealer } from '../../core/middlewares/auth.js';

export const bidsRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Złożenie oferty (brutto) na aukcję
  app.post('/api/auctions/:id/bids', { preHandler: [verifyAuth, requireDealer] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { amount } = placeBidSchema.parse(request.body);
    return reply.status(201).send(await BidsService.placeBid(id, request.authUser!.id, amount));
  });

  // Moje oferty (wszystkie aukcje, w których uczestniczę)
  app.get('/api/my/bids', { preHandler: [verifyAuth, requireDealer] }, async (request) => {
    return BidsService.myBids(request.authUser!.id);
  });
};
