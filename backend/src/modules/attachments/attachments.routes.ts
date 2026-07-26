/**
 * Opis: Trasy załączników ogłoszenia. Zarządzanie tylko dla importera; pliki
 * serwowane publicznie pod /uploads (jak zdjęcia), więc otwierają się na aukcji.
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { AttachmentsService } from './attachments.service.js';
import { verifyAuth, requireImporter } from '../../core/middlewares/auth.js';
import { BadRequestError } from '../../core/exceptions/ApiError.js';

export const attachmentsRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  app.get('/api/listings/:id/attachments', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return AttachmentsService.listByListing(id);
  });

  // Upload załączników (multipart, sekwencyjnie)
  app.post('/api/listings/:id/attachments', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    if (!request.isMultipart()) throw new BadRequestError('Oczekiwano danych multipart/form-data.');
    const actor = { id: request.authUser!.id, name: request.authUser!.fullName };
    let count = 0;
    for await (const part of request.files()) {
      await AttachmentsService.upload(id, [part], actor);
      count++;
    }
    if (count === 0) throw new BadRequestError('Nie przesłano żadnych plików.');
    return AttachmentsService.listByListing(id);
  });

  app.delete('/api/attachments/:attachmentId', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { attachmentId } = request.params as { attachmentId: string };
    return AttachmentsService.remove(attachmentId);
  });
};
