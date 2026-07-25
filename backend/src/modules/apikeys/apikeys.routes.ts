/**
 * Opis: Trasy kluczy API (tylko administrator).
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { ApiKeysService } from './apikeys.service.js';
import { verifyAuth, requireAdmin } from '../../core/middlewares/auth.js';

const createSchema = z.object({
  name: z.string().min(1, 'Podaj nazwę klucza'),
  userId: z.string().optional(), // domyślnie: bieżący admin
});

export const apikeysRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  app.get('/api/api-keys', { preHandler: [verifyAuth, requireAdmin] }, async () => {
    return ApiKeysService.list();
  });

  app.post('/api/api-keys', { preHandler: [verifyAuth, requireAdmin] }, async (request, reply) => {
    const { name, userId } = createSchema.parse(request.body);
    const created = await ApiKeysService.create(name, userId || request.authUser!.id, request.authUser!.id);
    return reply.status(201).send(created);
  });

  app.patch('/api/api-keys/:id', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const { id } = request.params as { id: string };
    const { isActive } = z.object({ isActive: z.boolean() }).parse(request.body);
    return ApiKeysService.setActive(id, isActive);
  });

  app.delete('/api/api-keys/:id', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const { id } = request.params as { id: string };
    return ApiKeysService.remove(id);
  });
};
