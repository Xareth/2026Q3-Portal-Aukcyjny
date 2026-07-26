/**
 * Opis: Składanie ofert (brutto) i przegląd ofert dealera. Walidacja postąpienia i modelu hybrydowego.
 */
import { prisma } from '../../core/database/client.js';
import { NotFoundError, BadRequestError, ForbiddenError } from '../../core/exceptions/ApiError.js';
import { effectiveStatus } from '../auctions/auctions.service.js';
import { sendMailAsync, isEmailConfigured } from '../../core/email/mailer.js';
import { outbidEmail } from '../../core/email/templates.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { EventsService } from '../notifications/events.service.js';

function num(d: any): number | null {
  if (d === null || d === undefined) return null;
  return typeof d === 'number' ? d : Number(d.toString());
}

export const BidsService = {
  async placeBid(auctionId: string, dealerId: string, amount: number) {
    const dealer = await prisma.user.findUnique({ where: { id: dealerId } });
    if (!dealer || !dealer.isActive) throw new ForbiddenError('Twoje konto jest nieaktywne.');

    const auction = await prisma.auction.findUnique({ where: { id: auctionId } });
    if (!auction) throw new NotFoundError('Nie znaleziono aukcji.');

    const status = effectiveStatus(auction);
    if (status !== 'ACTIVE') throw new BadRequestError('Aukcja nie jest aktywna — nie można składać ofert.');

    const top = await prisma.bid.findFirst({
      where: { auctionId },
      orderBy: [{ amount: 'desc' }, { createdAt: 'asc' }],
    });
    const min = num(auction.minPostapienie) ?? 500;

    if (top) {
      if (top.dealerId === dealerId) {
        throw new BadRequestError('Już prowadzisz w tej aukcji — nie musisz przebijać własnej oferty.');
      }
      const required = (num(top.amount) ?? 0) + min;
      if (amount < required) {
        throw new BadRequestError(`Oferta musi wynosić co najmniej ${required.toLocaleString('pl-PL')} zł (aktualna najwyższa + postąpienie).`);
      }
    } else {
      const wywolawcza = num(auction.cenaWywolawcza);
      if (wywolawcza !== null && amount < wywolawcza) {
        throw new BadRequestError(`Pierwsza oferta musi wynosić co najmniej cenę wywoławczą: ${wywolawcza.toLocaleString('pl-PL')} zł.`);
      }
    }

    const bid = await prisma.bid.create({ data: { auctionId, dealerId, amount } });

    // Powiadom poprzedniego lidera, że został przebity (fire-and-forget)
    if (top && top.dealerId !== dealerId && isEmailConfigured()) {
      const prevDealer = await prisma.user.findUnique({ where: { id: top.dealerId } });
      if (prevDealer?.email) {
        const listing = await prisma.listing.findUnique({
          where: { id: auction.listingId },
          select: { marka: true, model: true, wersja: true },
        });
        const vehicle = [listing?.marka, listing?.model, listing?.wersja].filter(Boolean).join(' ') || 'pojazd';
        sendMailAsync({ to: prevDealer.email, ...outbidEmail(prevDealer.fullName, vehicle, amount, auctionId) });
      }
    }

    // Anti-sniping: jeśli oferta wpłynęła w ostatnich N minutach, przesuń koniec
    // aukcji tak, aby pozostało dokładnie N minut od teraz.
    let endAt = auction.endAt;
    let extended = false;
    const window = auction.antiSnipingMinutes ?? 0;
    if (window > 0 && auction.endAt) {
      const now = new Date();
      const remainingMs = auction.endAt.getTime() - now.getTime();
      if (remainingMs <= window * 60_000) {
        endAt = new Date(now.getTime() + window * 60_000);
        await prisma.auction.update({ where: { id: auctionId }, data: { endAt } });
        extended = true;
      }
    }

    // Historia aukcji + powiadomienia w aplikacji (nie mogą wywrócić złożenia oferty)
    try {
      const listing = await prisma.listing.findUnique({
        where: { id: auction.listingId },
        select: { marka: true, model: true, wersja: true },
      });
      const vehicle = [listing?.marka, listing?.model, listing?.wersja].filter(Boolean).join(' ') || 'pojazd';
      const dealerLabel = dealer.companyName || dealer.fullName;
      const kwota = amount.toLocaleString('pl-PL');

      // Dziennik zdarzeń (historia u importera)
      await EventsService.log(auctionId, {
        type: 'BID',
        message: `${dealerLabel} złożył ofertę ${kwota} zł`,
        amount,
        actorId: dealerId,
        actorName: dealerLabel,
      });
      if (extended) {
        await EventsService.log(auctionId, {
          type: 'EXTENDED',
          message: `Aukcja przedłużona (anti-sniping) — nowy koniec ${endAt?.toLocaleString('pl-PL')}`,
        });
      }

      // Powiadom pracowników importera o podbiciu ceny
      const staff = await NotificationsService.importerStaffIds();
      await NotificationsService.notifyMany(staff, {
        type: 'BID_PLACED',
        title: 'Nowa oferta',
        body: `${dealerLabel} podbił „${vehicle}" do ${kwota} zł`,
        auctionId,
      });

      // Powiadom pozostałych dealerów uczestniczących w aukcji (zostali przebici)
      const others = await prisma.bid.findMany({
        where: { auctionId, dealerId: { not: dealerId } },
        distinct: ['dealerId'],
        select: { dealerId: true },
      });
      await NotificationsService.notifyMany(others.map((o) => o.dealerId), {
        type: 'OUTBID',
        title: 'Przebito Twoją ofertę',
        body: `W aukcji „${vehicle}" pojawiła się wyższa oferta: ${kwota} zł`,
        auctionId,
      });
    } catch {
      // powiadomienia/historia są pomocnicze — ignorujemy błędy
    }

    return {
      ok: true,
      bid: { id: bid.id, amount: num(bid.amount), createdAt: bid.createdAt },
      currentHighest: num(bid.amount),
      amILeading: true,
      minNextBid: (num(bid.amount) ?? 0) + min,
      endAt,
      extended,
      antiSnipingMinutes: window,
    };
  },

  /** Wszystkie aukcje, w których dealer składał oferty, z jego najlepszą ofertą i wynikiem. */
  async myBids(dealerId: string) {
    const bids = await prisma.bid.findMany({
      where: { dealerId },
      orderBy: { createdAt: 'desc' },
      include: {
        auction: {
          include: {
            listing: {
              select: {
                id: true, marka: true, model: true, wersja: true, rokProdukcji: true, vin: true,
                photos: { where: { isMain: true }, take: 1, select: { url: true } },
              },
            },
          },
        },
      },
    });

    // Grupujemy po aukcji
    const byAuction = new Map<string, typeof bids>();
    for (const b of bids) {
      const arr = byAuction.get(b.auctionId) ?? [];
      arr.push(b);
      byAuction.set(b.auctionId, arr);
    }

    const now = new Date();
    const result = [];
    for (const [auctionId, list] of byAuction) {
      const auction = list[0].auction;
      const myBest = list.reduce((mx, b) => Math.max(mx, num(b.amount) ?? 0), 0);
      const top = await prisma.bid.findFirst({
        where: { auctionId },
        orderBy: [{ amount: 'desc' }, { createdAt: 'asc' }],
      });
      const status = effectiveStatus(auction, now);
      const currentHighest = top ? num(top.amount) : null;
      const amILeading = !!(top && top.dealerId === dealerId);

      let outcome: 'LEADING' | 'OUTBID' | 'WON' | 'LOST' | 'PENDING' = 'PENDING';
      if (status === 'ACTIVE') outcome = amILeading ? 'LEADING' : 'OUTBID';
      else if (status === 'AWARDED') {
        const won = auction.awardedBidId
          ? (await prisma.bid.findUnique({ where: { id: auction.awardedBidId } }))?.dealerId === dealerId
          : false;
        outcome = won ? 'WON' : 'LOST';
      } else if (status === 'ENDED') outcome = 'PENDING';
      else if (status === 'CANCELLED') outcome = 'LOST';

      result.push({
        auctionId,
        status,
        endAt: auction.endAt,
        myBestBid: myBest,
        currentHighest,
        amILeading,
        outcome,
        bidsCount: list.length,
        listing: {
          ...auction.listing,
          mainPhoto: (auction.listing as any).photos?.[0]?.url ?? null,
        },
      });
    }
    // Sort: aktywne najpierw, potem po dacie zakończenia malejąco
    return result.sort((a, b) => {
      if (a.status === 'ACTIVE' && b.status !== 'ACTIVE') return -1;
      if (b.status === 'ACTIVE' && a.status !== 'ACTIVE') return 1;
      return (b.endAt?.getTime() ?? 0) - (a.endAt?.getTime() ?? 0);
    });
  },
};
