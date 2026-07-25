/**
 * Opis: Trasy galerii zdjęć. Upload (multipart), zdjęcie główne, kolejność, usuwanie. Tylko importer.
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { MediaService } from './media.service.js';
import { verifyAuth, requireImporter } from '../../core/middlewares/auth.js';
import { BadRequestError } from '../../core/exceptions/ApiError.js';
import { z } from 'zod';

export const mediaRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Upload wielu zdjęć do ogłoszenia.
  // @fastify/multipart wymaga konsumpcji każdego strumienia zanim przejdziemy do kolejnego,
  // dlatego zapisujemy pliki sekwencyjnie (po jednym).
  app.post('/api/listings/:id/photos', { preHandler: [verifyAuth, requireImporter] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    if (!request.isMultipart()) throw new BadRequestError('Oczekiwano danych multipart/form-data.');

    let count = 0;
    for await (const part of request.files()) {
      await MediaService.uploadPhotos(id, [part]);
      count++;
    }
    if (count === 0) throw new BadRequestError('Nie przesłano żadnych plików.');

    return reply.status(201).send(await MediaService.listByListing(id));
  });

  app.get('/api/listings/:id/photos', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return MediaService.listByListing(id);
  });

  app.patch('/api/photos/:photoId/main', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { photoId } = request.params as { photoId: string };
    return MediaService.setMain(photoId);
  });

  app.patch('/api/listings/:id/photos/order', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    const { orderedIds } = z.object({ orderedIds: z.array(z.string()) }).parse(request.body);
    return MediaService.reorder(id, orderedIds);
  });

  app.delete('/api/photos/:photoId', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { photoId } = request.params as { photoId: string };
    return MediaService.remove(photoId);
  });
};
