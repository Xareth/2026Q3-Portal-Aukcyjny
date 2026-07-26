import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { attachmentsRoutes } from './attachments.routes.js';

const attachmentsModule: FastifyPluginAsync = async (app: FastifyInstance) => {
  await app.register(attachmentsRoutes);
};

export default attachmentsModule;
