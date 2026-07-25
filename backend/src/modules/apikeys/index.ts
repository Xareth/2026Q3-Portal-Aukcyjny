import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { apikeysRoutes } from './apikeys.routes.js';

const apikeysModule: FastifyPluginAsync = async (app: FastifyInstance) => {
  await app.register(apikeysRoutes);
};

export default apikeysModule;
