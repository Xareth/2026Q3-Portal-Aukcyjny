/**
 * Opis: Trasy zarządzania użytkownikami. Odczyt dla importera, zapis tylko dla administratora.
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { UsersService } from './users.service.js';
import { createUserSchema, updateUserSchema, resetPasswordSchema, roleEnum } from './users.schemas.js';
import { buildUsersTemplate, importUsersFromBuffer } from './users.excel.js';
import { verifyAuth, requireImporter, requireAdmin } from '../../core/middlewares/auth.js';
import { BadRequestError } from '../../core/exceptions/ApiError.js';

export const usersRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // requireAdmin, nie requireImporter: to pełna książka adresowa portalu razem z
  // kontami administratorów, a interfejs korzysta z niej wyłącznie na ekranach admina.
  app.get('/api/users', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const { role } = request.query as { role?: string };
    // Nieznana wartość trafiała wprost do Prismy jako enum i kończyła się 500.
    const parsed = role ? roleEnum.safeParse(role) : null;
    if (parsed && !parsed.success) throw new BadRequestError('Nieznana rola.');
    return UsersService.list(parsed?.data);
  });

  // Pobierz szablon Excel do wypełnienia (admin)
  app.get('/api/users/template.xlsx', { preHandler: [verifyAuth, requireAdmin] }, async (request, reply) => {
    const buf = await buildUsersTemplate();
    reply.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    reply.header('Content-Disposition', 'attachment; filename="uzytkownicy-szablon.xlsx"');
    return reply.send(buf);
  });

  // Import użytkowników z wgranego pliku Excel (admin, multipart)
  app.post('/api/users/import', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    if (!request.isMultipart()) throw new BadRequestError('Oczekiwano pliku (multipart/form-data).');
    const file = await request.file();
    if (!file) throw new BadRequestError('Nie przesłano pliku.');
    const buffer = await file.toBuffer();
    return importUsersFromBuffer(buffer);
  });

  app.get('/api/users/:id', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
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
