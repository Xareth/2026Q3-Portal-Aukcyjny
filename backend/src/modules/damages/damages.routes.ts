/**
 * Opis: Trasy szkód komunikacyjnych. Zarządzanie tylko dla importera.
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { DamagesService } from './damages.service.js';
import { verifyAuth, requireImporter } from '../../core/middlewares/auth.js';
import { BadRequestError } from '../../core/exceptions/ApiError.js';
import { optionalPlainText, moneySchema } from '../../core/utils/validators.js';

const damageSchema = z.object({
  opis: optionalPlainText(2000, 'Opis szkody'),
  // Wcześniej dowolny string/liczba leciały wprost do Decimal(12,2): ujemna kwota
  // zaniżała sumę szkód pokazywaną dealerowi, a tekst wywracał zapis błędem bazy.
  kwota: moneySchema.nullish(),
});

export const damagesRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  app.get('/api/listings/:id/damages', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return DamagesService.listByListing(id);
  });

  app.post('/api/listings/:id/damages', { preHandler: [verifyAuth, requireImporter] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const input = damageSchema.parse(request.body);
    const actor = { id: request.authUser!.id, name: request.authUser!.fullName };
    return reply.status(201).send(await DamagesService.create(id, input, actor));
  });

  app.patch('/api/damages/:damageId', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { damageId } = request.params as { damageId: string };
    return DamagesService.update(damageId, damageSchema.parse(request.body));
  });

  app.delete('/api/damages/:damageId', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { damageId } = request.params as { damageId: string };
    return DamagesService.remove(damageId);
  });

  // Upload zdjęć szkody (multipart, sekwencyjnie)
  app.post('/api/damages/:damageId/photos', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { damageId } = request.params as { damageId: string };
    if (!request.isMultipart()) throw new BadRequestError('Oczekiwano danych multipart/form-data.');
    let count = 0;
    for await (const part of request.files()) {
      await DamagesService.uploadPhotos(damageId, [part]);
      count++;
    }
    if (count === 0) throw new BadRequestError('Nie przesłano żadnych plików.');
    return DamagesService.getOne(damageId);
  });

  app.delete('/api/damage-photos/:photoId', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { photoId } = request.params as { photoId: string };
    return DamagesService.removePhoto(photoId);
  });
};
