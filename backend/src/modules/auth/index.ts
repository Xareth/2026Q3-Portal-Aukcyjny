import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { authRoutes } from './auth.routes.js';

const authModule: FastifyPluginAsync = async (app: FastifyInstance) => {
  await app.register(authRoutes);
};

export default authModule;
