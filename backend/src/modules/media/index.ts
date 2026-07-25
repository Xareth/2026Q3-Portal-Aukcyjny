import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { mediaRoutes } from './media.routes.js';

const mediaModule: FastifyPluginAsync = async (app: FastifyInstance) => {
  await app.register(mediaRoutes);
};

export default mediaModule;
