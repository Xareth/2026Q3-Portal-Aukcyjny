/**
 * Opis: Trasy słownika marek i modeli. Odczyt dla zalogowanych, dodawanie/usuwanie dla importera.
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { VehiclesService } from './vehicles.service.js';
import { verifyAuth, requireImporter } from '../../core/middlewares/auth.js';

export const vehiclesRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  app.get('/api/car-makes', { preHandler: [verifyAuth] }, async () => {
    return VehiclesService.listMakes();
  });

  app.post('/api/car-makes', { preHandler: [verifyAuth, requireImporter] }, async (request, reply) => {
    const { name } = z.object({ name: z.string().min(1) }).parse(request.body);
    return reply.status(201).send(await VehiclesService.createMake(name));
  });

  app.post('/api/car-models', { preHandler: [verifyAuth, requireImporter] }, async (request, reply) => {
    const { makeId, name } = z.object({ makeId: z.string().min(1), name: z.string().min(1) }).parse(request.body);
    return reply.status(201).send(await VehiclesService.createModel(makeId, name));
  });

  app.patch('/api/car-makes/:id', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    const { name } = z.object({ name: z.string().min(1) }).parse(request.body);
    return VehiclesService.renameMake(id, name);
  });

  app.patch('/api/car-models/:id', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    const { name } = z.object({ name: z.string().min(1) }).parse(request.body);
    return VehiclesService.renameModel(id, name);
  });

  app.delete('/api/car-makes/:id', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return VehiclesService.deleteMake(id);
  });

  app.delete('/api/car-models/:id', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return VehiclesService.deleteModel(id);
  });
};
