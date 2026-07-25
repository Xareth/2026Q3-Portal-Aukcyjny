import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { bidsRoutes } from './bids.routes.js';

const bidsModule: FastifyPluginAsync = async (app: FastifyInstance) => {
  await app.register(bidsRoutes);
};

export default bidsModule;
