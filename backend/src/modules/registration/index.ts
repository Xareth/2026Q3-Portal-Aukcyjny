import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { registrationRoutes } from './registration.routes.js';

const registrationModule: FastifyPluginAsync = async (app: FastifyInstance) => {
  await app.register(registrationRoutes);
};

export default registrationModule;
