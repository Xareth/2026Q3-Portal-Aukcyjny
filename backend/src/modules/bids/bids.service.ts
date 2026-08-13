/**
 * Opis: Składanie ofert (brutto) i przegląd ofert dealera. Walidacja postąpienia i modelu hybrydowego.
 */
import { prisma } from '../../core/database/client.js';
import { NotFoundError, BadRequestError, ForbiddenError } from '../../core/exceptions/ApiError.js';
import { effectiveStatus, maskVin } from '../auctions/auctions.service.js';
import { canDealerSee } from '../auctions/targeting.js';
import { sendMailAsync, isEmailConfigured } from '../../core/email/mailer.js';
import { outbidEmail } from '../../core/email/templates.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { EventsService } from '../notifications/events.service.js';
import { validateBidAmount, minNextBid, DEFAULT_STEP } from '../../core/utils/bidding.js';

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

    /**
     * Grupy mailingowe działają też tutaj, nie tylko na liście aukcji. Sam filtr
     * widoczności zatrzymuje przeglądanie, ale nie żądanie POST wysłane wprost na
     * znany identyfikator — aukcja zamknięta dla grupy musi odrzucać także oferty.
     */
    if (!(await canDealerSee(auctionId, dealerId))) {
      throw new NotFoundError('Nie znaleziono aukcji.');
    }

    const min = num(auction.minPostapienie) ?? DEFAULT_STEP;
    const anchor = num(auction.cenaWywolawcza);

    /**
     * Odczyt najwyższej oferty, walidacja i zapis muszą być niepodzielne.
     * Bez tego dwóch dealerów licytujących w tej samej chwili odczytywało ten sam
     * stan, obaj przechodzili walidację i obaj dostawali odpowiedź „prowadzisz",
     * a o liderze decydowała kolejność INSERT-u.
     *
     * Poziom Serializable sprawia, że przy równoczesnym przebiciu jedna
     * transakcja zostaje wycofana przez bazę i jej autor dostaje uczciwy błąd
     * zamiast fałszywego potwierdzenia.
     */
    const { bid, top } = await prisma.$transaction(async (tx) => {
      const najwyzsza = await tx.bid.findFirst({
        where: { auctionId },
        orderBy: [{ amount: 'desc' }, { createdAt: 'asc' }],
      });

      if (najwyzsza && najwyzsza.dealerId === dealerId) {
        throw new BadRequestError('Już prowadzisz w tej aukcji — nie musisz przebijać własnej oferty.');
      }

      // Pełna reguła: pełne złote, próg (najwyższa + postąpienie) i trafienie w siatkę postąpień.
      const violation = validateBidAmount(amount, anchor, min, najwyzsza ? num(najwyzsza.amount) : null);
      if (violation) throw new BadRequestError(violation.message);

      const utworzona = await tx.bid.create({ data: { auctionId, dealerId, amount } });
      return { bid: utworzona, top: najwyzsza };
    }, { isolationLevel: 'Serializable' }).catch((err: any) => {
      // P2034 = konflikt serializacji: ktoś zdążył złożyć ofertę w tej samej chwili.
      // Bez tego dealer dostawał surowe „Błąd operacji na bazie danych.".
      if (err?.code === 'P2034') {
        throw new BadRequestError('W tej samej chwili wpłynęła inna oferta — odśwież stronę i spróbuj ponownie.');
      }
      throw err;
    });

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
      minNextBid: minNextBid(anchor, min, num(bid.amount)),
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
                // vin pobierany, ale przed zwróceniem maskowany — patrz niżej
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
          // Pełny VIN dopiero po wygranej — spójnie z /api/auctions/:id/view.
          // Wcześniej ta trasa obchodziła maskowanie i podawała pełny numer
          // każdemu, kto raz złożył ofertę.
          vin: outcome === 'WON'
            ? (auction.listing as any).vin
            : maskVin((auction.listing as any).vin),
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
