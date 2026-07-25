import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { equipmentRoutes } from './equipment.routes.js';

const equipmentModule: FastifyPluginAsync = async (app: FastifyInstance) => {
  await app.register(equipmentRoutes);
};

export default equipmentModule;
