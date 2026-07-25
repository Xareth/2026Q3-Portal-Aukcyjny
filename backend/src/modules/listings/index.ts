import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { listingsRoutes } from './listings.routes.js';

const listingsModule: FastifyPluginAsync = async (app: FastifyInstance) => {
  await app.register(listingsRoutes);
};

export default listingsModule;
