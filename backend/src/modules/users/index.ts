import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { usersRoutes } from './users.routes.js';

const usersModule: FastifyPluginAsync = async (app: FastifyInstance) => {
  await app.register(usersRoutes);
};

export default usersModule;
