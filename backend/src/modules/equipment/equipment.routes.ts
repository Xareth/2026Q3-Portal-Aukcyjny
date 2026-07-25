/**
 * Opis: Trasy słownika wyposażenia. Odczyt dla zalogowanych, edycja dla importera.
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { EquipmentService } from './equipment.service.js';
import {
  createGroupSchema,
  updateGroupSchema,
  createFieldSchema,
  updateFieldSchema,
} from './equipment.schemas.js';
import { verifyAuth, requireImporter } from '../../core/middlewares/auth.js';

export const equipmentRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Pełny słownik (do budowy formularzy i wyświetlania). includeInactive tylko dla importera.
  app.get('/api/equipment/dictionary', { preHandler: [verifyAuth] }, async (request) => {
    const { all } = request.query as { all?: string };
    const includeInactive = all === '1' && request.authUser!.role !== 'DEALER';
    return EquipmentService.dictionary(includeInactive);
  });

  // ── Grupy
  app.post('/api/equipment/groups', { preHandler: [verifyAuth, requireImporter] }, async (request, reply) => {
    const input = createGroupSchema.parse(request.body);
    return reply.status(201).send(await EquipmentService.createGroup(input));
  });

  app.patch('/api/equipment/groups/:id', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return EquipmentService.updateGroup(id, updateGroupSchema.parse(request.body));
  });

  app.delete('/api/equipment/groups/:id', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return EquipmentService.deleteGroup(id);
  });

  // ── Pola
  app.post('/api/equipment/fields', { preHandler: [verifyAuth, requireImporter] }, async (request, reply) => {
    const input = createFieldSchema.parse(request.body);
    return reply.status(201).send(await EquipmentService.createField(input));
  });

  app.patch('/api/equipment/fields/:id', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return EquipmentService.updateField(id, updateFieldSchema.parse(request.body));
  });

  app.delete('/api/equipment/fields/:id', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return EquipmentService.deleteField(id);
  });
};
