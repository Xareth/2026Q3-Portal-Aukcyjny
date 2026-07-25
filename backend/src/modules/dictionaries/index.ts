import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { dictionariesRoutes } from './dictionaries.routes.js';

const dictionariesModule: FastifyPluginAsync = async (app: FastifyInstance) => {
  await app.register(dictionariesRoutes);
};

export default dictionariesModule;
