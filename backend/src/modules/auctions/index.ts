import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { auctionsRoutes } from './auctions.routes.js';
import { AuctionsService } from './auctions.service.js';
import { logger } from '../../core/logger/pino.js';

const auctionsModule: FastifyPluginAsync = async (app: FastifyInstance) => {
  await app.register(auctionsRoutes);
};

// Sweeper: co 30 s aktualizuje statusy aukcji wg czasu (start/koniec).
export async function init(_app: FastifyInstance) {
  const run = () => AuctionsService.sweepStatuses().catch((err) => logger.error({ err }, 'Błąd sweepera aukcji'));
  run();
  setInterval(run, 30_000);
  logger.info('Sweeper aukcji uruchomiony (co 30 s)');
}

export default auctionsModule;
