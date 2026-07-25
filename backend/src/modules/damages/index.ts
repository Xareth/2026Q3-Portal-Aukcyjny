import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { damagesRoutes } from './damages.routes.js';

const damagesModule: FastifyPluginAsync = async (app: FastifyInstance) => {
  await app.register(damagesRoutes);
};

export default damagesModule;
