/**
 * Opis: Trasy ogłoszeń (warstwa importera). Pełny CRUD + zarządzanie wyposażeniem i statusem.
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { ListingsService } from './listings.service.js';
import {
  createListingSchema,
  updateListingSchema,
  setEquipmentSchema,
  listingStatusEnum,
} from './listings.schemas.js';
import { verifyAuth, requireImporter } from '../../core/middlewares/auth.js';
import { z } from 'zod';

export const listingsRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  app.get('/api/listings', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { status, search } = request.query as { status?: string; search?: string };
    return ListingsService.list({ status, search });
  });

  app.get('/api/listings/:id', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return ListingsService.get(id);
  });

  app.post('/api/listings', { preHandler: [verifyAuth, requireImporter] }, async (request, reply) => {
    const input = createListingSchema.parse(request.body);
    const listing = await ListingsService.create(input, request.authUser!.id);
    return reply.status(201).send(listing);
  });

  app.patch('/api/listings/:id', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    const input = updateListingSchema.parse(request.body);
    return ListingsService.update(id, input);
  });

  app.put('/api/listings/:id/equipment', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    const { equipment } = setEquipmentSchema.parse(request.body);
    return ListingsService.setEquipment(id, equipment);
  });

  app.patch('/api/listings/:id/status', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    const { status } = z.object({ status: listingStatusEnum }).parse(request.body);
    return ListingsService.setStatus(id, status);
  });

  app.delete('/api/listings/:id', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return ListingsService.remove(id);
  });
};
