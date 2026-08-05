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
import { BadRequestError } from '../../core/exceptions/ApiError.js';
import { z } from 'zod';

export const listingsRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  app.get('/api/listings', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { status, search } = request.query as { status?: string; search?: string };
    // Nieznana wartość trafiała wprost do Prismy jako enum i kończyła się 500.
    const parsed = status ? listingStatusEnum.safeParse(status) : null;
    if (parsed && !parsed.success) throw new BadRequestError('Nieznany status ogłoszenia.');
    return ListingsService.list({ status: parsed?.data, search });
  });

  // Lejek: ogłoszenia + aukcje jako jeden proces (jeden wiersz = jedno ogłoszenie z etapem).
  app.get('/api/pipeline', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { search } = request.query as { search?: string };
    return ListingsService.pipeline({ search });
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
    return ListingsService.update(id, input, { id: request.authUser!.id, name: request.authUser!.fullName });
  });

  app.put('/api/listings/:id/equipment', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    const { equipment } = setEquipmentSchema.parse(request.body);
    return ListingsService.setEquipment(id, equipment, { id: request.authUser!.id, name: request.authUser!.fullName });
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
