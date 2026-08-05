/**
 * Opis: Dziennik zdarzeń aukcji (historia) — zapis i odczyt osi czasu dla importera.
 */
import { prisma } from '../../core/database/client.js';

function num(d: any): number | null {
  if (d === null || d === undefined) return null;
  return typeof d === 'number' ? d : Number(d.toString());
}

type EventPayload = {
  type: string;
  message: string;
  amount?: number | null;
  actorId?: string | null;
  actorName?: string | null;
};

export const EventsService = {
  /** Zapisz zdarzenie aukcji. Nie rzuca — historia nigdy nie blokuje operacji głównej. */
  async log(auctionId: string, p: EventPayload) {
    try {
      return await prisma.auctionEvent.create({
        data: {
          auctionId,
          type: p.type,
          message: p.message,
          amount: p.amount ?? null,
          actorId: p.actorId ?? null,
          actorName: p.actorName ?? null,
        },
      });
    } catch {
      return null;
    }
  },

  /** Historia aukcji — od najnowszego zdarzenia. */
  async listForAuction(auctionId: string) {
    const events = await prisma.auctionEvent.findMany({
      where: { auctionId },
      orderBy: { createdAt: 'desc' },
    });
    return events.map((e) => ({
      id: e.id,
      type: e.type,
      message: e.message,
      amount: num(e.amount),
      actorName: e.actorName,
      createdAt: e.createdAt,
    }));
  },

  /**
   * Historia publiczna (dla dealera) — bez pojedynczych ofert (BID), które
   * ujawniałyby innych licytujących, i bez `actorName`, które ujawniałoby
   * zewnętrznym dealerom personalia pracowników importera. Pokazuje zmiany
   * ogłoszenia i zdarzenia cyklu życia aukcji.
   */
  async listForAuctionPublic(auctionId: string) {
    const events = await prisma.auctionEvent.findMany({
      where: { auctionId, type: { not: 'BID' } },
      orderBy: { createdAt: 'desc' },
    });
    return events.map((e) => ({
      id: e.id,
      type: e.type,
      message: e.message,
      createdAt: e.createdAt,
    }));
  },
};
