import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { auctionsRoutes } from './auctions.routes.js';
import { AuctionsService } from './auctions.service.js';
import { logger } from '../../core/logger/pino.js';

const auctionsModule: FastifyPluginAsync = async (app: FastifyInstance) => {
  await app.register(auctionsRoutes);
};

/**
 * Zadania cykliczne modułu aukcji:
 *  - co 30 s  — statusy aukcji wg czasu (start/koniec) i powiadomienie o starcie,
 *  - co 10 min — zapowiedzi przedaukcyjne w skonfigurowanych progach.
 *
 * Oba przebiegi mają wartownika `w toku`. Wysyłają e-maile i zapisują dziennik
 * wysyłek, więc nałożenie się dwóch przebiegów (wolna baza, wolny SMTP) oznaczałoby
 * podwójne powiadomienie o tej samej aukcji.
 */
function cyklicznie(nazwa: string, intervalMs: number, zadanie: () => Promise<void>) {
  let wToku = false;
  const run = async () => {
    if (wToku) return;
    wToku = true;
    try {
      await zadanie();
    } catch (err) {
      logger.error({ err }, `Błąd zadania cyklicznego: ${nazwa}`);
    } finally {
      wToku = false;
    }
  };
  void run();
  setInterval(() => void run(), intervalMs);
}

export async function init(_app: FastifyInstance) {
  cyklicznie('sweeper aukcji', 30_000, () => AuctionsService.sweepStatuses());
  cyklicznie('zapowiedzi przedaukcyjne', 10 * 60_000, () => AuctionsService.sweepPreAuctionReports());
  logger.info('Sweeper aukcji uruchomiony (co 30 s), zapowiedzi przedaukcyjne (co 10 min)');
}

export default auctionsModule;
