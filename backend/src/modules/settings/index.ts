import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { settingsRoutes } from './settings.routes.js';

const settingsModule: FastifyPluginAsync = async (app: FastifyInstance) => {
  await app.register(settingsRoutes);
};

export default settingsModule;
