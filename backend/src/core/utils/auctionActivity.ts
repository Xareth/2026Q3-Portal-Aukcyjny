/**
 * Opis: Zapis zmian ogłoszenia do historii aukcji (widocznej dla wszystkich) oraz
 * powiadomienie uczestników, gdy aukcja trwa. Wspólne dla edycji ogłoszenia,
 * wyposażenia, szkód i załączników.
 */
import { prisma } from '../database/client.js';
import { effectiveStatus } from '../../modules/auctions/auctions.service.js';
import { EventsService } from '../../modules/notifications/events.service.js';
import { NotificationsService } from '../../modules/notifications/notifications.service.js';

/** Loguje zmianę ogłoszenia do historii jego aukcji (jeśli aukcja jest w toku). */
export async function logAuctionChangeForListing(
  listingId: string,
  actor: { id?: string | null; name?: string | null } | null,
  message: string,
) {
  try {
    const auction = await prisma.auction.findUnique({ where: { listingId } });
    if (!auction) return;
    const eff = effectiveStatus(auction);
    // Historię zmian trzymamy dla aukcji zaplanowanych, trwających i zakończonych
    // (czekających na decyzję) — nie dla szkiców/anulowanych/rozstrzygniętych.
    if (!['SCHEDULED', 'ACTIVE', 'ENDED'].includes(eff)) return;

    await EventsService.log(auction.id, {
      type: 'LISTING_EDIT',
      message,
      actorId: actor?.id ?? null,
      actorName: actor?.name ?? null,
    });

    // Podczas trwającej aukcji powiadom licytujących o zmianie.
    if (eff === 'ACTIVE') {
      const parts = await prisma.bid.findMany({
        where: { auctionId: auction.id },
        distinct: ['dealerId'],
        select: { dealerId: true },
      });
      if (parts.length) {
        const listing = await prisma.listing.findUnique({
          where: { id: listingId },
          select: { marka: true, model: true },
        });
        const vehicle = [listing?.marka, listing?.model].filter(Boolean).join(' ') || 'pojazd';
        await NotificationsService.notifyMany(parts.map((p) => p.dealerId), {
          type: 'LISTING_EDIT',
          title: 'Zaktualizowano ogłoszenie',
          body: `Zmieniono szczegóły aukcji „${vehicle}"`,
          auctionId: auction.id,
        });
      }
    }
  } catch {
    /* historia/powiadomienia pomocnicze — nie blokują operacji */
  }
}
