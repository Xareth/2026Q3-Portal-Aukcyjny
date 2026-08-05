/**
 * Opis: Dziennik zdarzeń aukcji (historia) — zapis i odczyt osi czasu dla importera.
 */
import { prisma } from '../../core/database/client.js';

function num(d: any): number | null {
  if (d === null || d === undefined) return null;
  return typeof d === 'number' ? d : Number(d.toString());
}

/**
 * Typy zdarzeń widoczne dla dealera. Celowo BEZ: BID (ujawnia licytujących),
 * AWARDED i ENDED (zawierają kwotę i nazwę zwycięzcy), LISTING_EDIT (zawiera
 * nazwy zmienionych pól i nazwy plików załączników).
 */
const PUBLICZNE_TYPY = ['CREATED', 'STARTED', 'EXTENDED', 'RELISTED', 'CANCELLED'] as const;

/** Treść pokazywana dealerowi — generowana tutaj, nie brana z zapisu dla importera. */
const KOMUNIKAT_PUBLICZNY: Record<string, string> = {
  CREATED: 'Aukcja utworzona',
  STARTED: 'Aukcja rozpoczęta',
  EXTENDED: 'Aukcja przedłużona (oferta w końcówce)',
  RELISTED: 'Aukcja wystawiona ponownie',
  CANCELLED: 'Aukcja anulowana',
};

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
   * Historia publiczna (dla dealera).
   *
   * Whitelista typów, nie blacklista. Wcześniejsze `type != 'BID'` dawało złudne
   * poczucie ochrony: kwoty i nazwa firmy zwycięzcy były wklejone w `message`
   * zdarzeń AWARDED i ENDED, a nazwy plików — w LISTING_EDIT. Publikujemy więc
   * wyłącznie zdarzenia cyklu życia aukcji i to z komunikatem generowanym tutaj,
   * a nie z treścią zapisaną dla importera.
   */
  async listForAuctionPublic(auctionId: string) {
    const events = await prisma.auctionEvent.findMany({
      where: { auctionId, type: { in: [...PUBLICZNE_TYPY] } },
      orderBy: { createdAt: 'desc' },
    });
    return events.map((e) => ({
      id: e.id,
      type: e.type,
      message: KOMUNIKAT_PUBLICZNY[e.type] ?? 'Zmiana w aukcji',
      createdAt: e.createdAt,
    }));
  },
};
