/**
 * Opis: Trasy zarządzania użytkownikami. Odczyt dla importera, zapis tylko dla administratora.
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { UsersService } from './users.service.js';
import { createUserSchema, updateUserSchema, resetPasswordSchema } from './users.schemas.js';
import { verifyAuth, requireImporter, requireAdmin } from '../../core/middlewares/auth.js';

export const usersRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  app.get('/api/users', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { role } = request.query as { role?: string };
    return UsersService.list(role);
  });

  app.get('/api/users/:id', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return UsersService.get(id);
  });

  app.post('/api/users', { preHandler: [verifyAuth, requireAdmin] }, async (request, reply) => {
    const input = createUserSchema.parse(request.body);
    const user = await UsersService.create(input);
    return reply.status(201).send(user);
  });

  app.patch('/api/users/:id', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const { id } = request.params as { id: string };
    const input = updateUserSchema.parse(request.body);
    return UsersService.update(id, input);
  });

  app.post('/api/users/:id/reset-password', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const { id } = request.params as { id: string };
    const { newPassword } = resetPasswordSchema.parse(request.body);
    return UsersService.resetPassword(id, newPassword);
  });

  // Ponowne wysłanie zaproszenia (link „ustaw hasło")
  app.post('/api/users/:id/invite', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const { id } = request.params as { id: string };
    return UsersService.resendInvite(id);
  });

  app.delete('/api/users/:id', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const { id } = request.params as { id: string };
    return UsersService.remove(id, request.authUser!.id);
  });
};
