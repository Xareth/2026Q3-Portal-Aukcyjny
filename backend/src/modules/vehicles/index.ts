import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { vehiclesRoutes } from './vehicles.routes.js';

const vehiclesModule: FastifyPluginAsync = async (app: FastifyInstance) => {
  await app.register(vehiclesRoutes);
};

export default vehiclesModule;
