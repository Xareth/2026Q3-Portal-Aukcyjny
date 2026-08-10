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
import { verifyAuth, requireImporter, requireAdmin } from '../../core/middlewares/auth.js';
import { BadRequestError, ForbiddenError } from '../../core/exceptions/ApiError.js';
import { z } from 'zod';

/** Hasło potwierdzające skasowanie wszystkich pojazdów (POST /api/listings/purge). */
const POTWIERDZENIE_CZYSZCZENIA = 'USUN-WSZYSTKO';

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

  // Podgląd czyszczenia: ile pojazdów i powiązanych rekordów zniknie.
  app.get('/api/listings/purge', { preHandler: [verifyAuth, requireAdmin] }, async () => {
    return { doUsuniecia: await ListingsService.purgeStats(), potwierdzenie: POTWIERDZENIE_CZYSZCZENIA };
  });

  // Skasowanie wszystkich pojazdów naraz. Nieodwracalne, dlatego wymaga ADMIN-a
  // i jawnego potwierdzenia w treści żądania — nie da się tego wywołać przypadkiem.
  app.post('/api/listings/purge', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const { potwierdzenie } = z.object({ potwierdzenie: z.string() }).parse(request.body ?? {});
    if (potwierdzenie !== POTWIERDZENIE_CZYSZCZENIA) {
      throw new BadRequestError(`Operacja nieodwracalna — wymagane potwierdzenie: {"potwierdzenie":"${POTWIERDZENIE_CZYSZCZENIA}"}.`);
    }
    const przed = await ListingsService.purgeStats();
    const usunieto = await ListingsService.purgeAll();
    request.log.warn({ actor: request.authUser?.email, przed, usunieto }, 'Wyczyszczono wszystkie pojazdy z portalu');
    return { ok: true, usunieto };
  });

  app.delete('/api/listings/:id', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    const { force } = request.query as { force?: string };
    // Wymuszone usunięcie kasuje też złożone oferty — to już zmiana historii
    // licytacji, więc zastrzeżone dla ADMIN-a.
    const wymus = force === 'true' || force === '1';
    if (wymus && request.authUser!.role !== 'ADMIN') {
      throw new ForbiddenError('Usunięcie ogłoszenia z ofertami wymaga roli ADMIN.');
    }
    return ListingsService.remove(id, { force: wymus });
  });
};
