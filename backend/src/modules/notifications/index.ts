import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { notificationsRoutes } from './notifications.routes.js';

const notificationsModule: FastifyPluginAsync = async (app: FastifyInstance) => {
  await app.register(notificationsRoutes);
};

export default notificationsModule;
