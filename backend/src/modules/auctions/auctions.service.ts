/**
 * Opis: Logika aukcji. Cykl życia (DRAFT→SCHEDULED→ACTIVE→ENDED→AWARDED),
 * model hybrydowy (dealer widzi tylko aktualnie najwyższą ofertę) oraz ręczne
 * rozstrzyganie przez importera. Kwoty w brutto.
 */
import { prisma } from '../../core/database/client.js';
import { NotFoundError, BadRequestError, ConflictError } from '../../core/exceptions/ApiError.js';
import { sendMailAsync, isEmailConfigured } from '../../core/email/mailer.js';
import { wonEmail, auctionEndedLeaderEmail } from '../../core/email/templates.js';
import type { CreateAuctionInput, UpdateAuctionInput } from './auctions.schemas.js';

/** Etykieta pojazdu „Marka Model Wersja". */
function vehicleLabel(l: { marka?: string | null; model?: string | null; wersja?: string | null } | null): string {
  if (!l) return 'pojazd';
  return [l.marka, l.model, l.wersja].filter(Boolean).join(' ') || 'pojazd';
}

/** Konwersja Prisma.Decimal → number|null. */
function num(d: any): number | null {
  if (d === null || d === undefined) return null;
  return typeof d === 'number' ? d : Number(d.toString());
}

/** Efektywny status aukcji z uwzględnieniem czasu (bez zapisu do bazy). */
export function effectiveStatus(a: { status: string; startAt: Date | null; endAt: Date | null }, now = new Date()): string {
  if (a.status === 'DRAFT' || a.status === 'CANCELLED' || a.status === 'AWARDED' || a.status === 'ENDED') {
    return a.status;
  }
  // SCHEDULED lub ACTIVE — liczymy wg czasu
  if (a.startAt && now < a.startAt) return 'SCHEDULED';
  if (a.endAt && now >= a.endAt) return 'ENDED';
  return 'ACTIVE';
}

/** Najwyższa oferta aukcji. */
async function highestBid(auctionId: string) {
  const bid = await prisma.bid.findFirst({
    where: { auctionId },
    orderBy: [{ amount: 'desc' }, { createdAt: 'asc' }],
  });
  return bid;
}

const listingCard = {
  id: true, marka: true, model: true, wersja: true, rokProdukcji: true,
  przebieg: true, rodzajPaliwa: true, skrzyniaRodzaj: true, moc: true,
  vin: true, cenaBrutto: true,
  photos: { where: { isMain: true }, take: 1, select: { url: true } },
} as const;

export const AuctionsService = {
  // ─────────────────────── IMPORTER ───────────────────────

  async create(input: CreateAuctionInput) {
    const listing = await prisma.listing.findUnique({ where: { id: input.listingId }, include: { auction: true } });
    if (!listing) throw new NotFoundError('Nie znaleziono ogłoszenia.');
    if (listing.auction) throw new ConflictError('To ogłoszenie ma już aukcję.');

    const now = new Date();
    let status: any = 'DRAFT';
    if (input.startAt && input.endAt) {
      if (input.endAt <= input.startAt) throw new BadRequestError('Zakończenie musi być późniejsze niż start.');
      if (input.autostart) {
        status = input.startAt <= now ? 'ACTIVE' : 'SCHEDULED';
      } else {
        status = 'SCHEDULED';
      }
    }

    // Publikujemy ogłoszenie, gdy trafia na aukcję
    if (listing.status === 'DRAFT') {
      await prisma.listing.update({ where: { id: listing.id }, data: { status: 'PUBLISHED' } });
    }

    return prisma.auction.create({
      data: {
        listingId: input.listingId,
        status,
        startAt: input.startAt ?? null,
        endAt: input.endAt ?? null,
        cenaWywolawcza: input.cenaWywolawcza ?? null,
        minPostapienie: input.minPostapienie ?? 500,
        antiSnipingMinutes: input.antiSnipingMinutes ?? 5,
      },
    });
  },

  async update(id: string, input: UpdateAuctionInput) {
    const auction = await prisma.auction.findUnique({ where: { id } });
    if (!auction) throw new NotFoundError('Nie znaleziono aukcji.');
    if (['AWARDED', 'CANCELLED'].includes(auction.status)) {
      throw new BadRequestError('Nie można edytować rozstrzygniętej lub anulowanej aukcji.');
    }
    if (input.startAt && input.endAt && input.endAt <= input.startAt) {
      throw new BadRequestError('Zakończenie musi być późniejsze niż start.');
    }
    return prisma.auction.update({
      where: { id },
      data: {
        startAt: input.startAt ?? undefined,
        endAt: input.endAt ?? undefined,
        cenaWywolawcza: input.cenaWywolawcza ?? undefined,
        minPostapienie: input.minPostapienie ?? undefined,
        antiSnipingMinutes: input.antiSnipingMinutes ?? undefined,
      },
    });
  },

  async start(id: string) {
    const auction = await prisma.auction.findUnique({ where: { id } });
    if (!auction) throw new NotFoundError('Nie znaleziono aukcji.');
    if (!auction.startAt || !auction.endAt) throw new BadRequestError('Ustaw datę startu i zakończenia przed uruchomieniem.');
    const now = new Date();
    if (auction.endAt <= now) throw new BadRequestError('Data zakończenia już minęła.');
    const status = auction.startAt <= now ? 'ACTIVE' : 'SCHEDULED';
    return prisma.auction.update({ where: { id }, data: { status } });
  },

  async cancel(id: string) {
    const auction = await prisma.auction.findUnique({ where: { id } });
    if (!auction) throw new NotFoundError('Nie znaleziono aukcji.');
    if (auction.status === 'AWARDED') throw new BadRequestError('Nie można anulować rozstrzygniętej aukcji.');
    return prisma.auction.update({ where: { id }, data: { status: 'CANCELLED' } });
  },

  /** Ręczne rozstrzygnięcie — importer wskazuje zwycięską ofertę. */
  async award(id: string, bidId: string, userId: string) {
    const auction = await prisma.auction.findUnique({ where: { id } });
    if (!auction) throw new NotFoundError('Nie znaleziono aukcji.');
    if (auction.status === 'AWARDED') throw new BadRequestError('Aukcja jest już rozstrzygnięta.');
    if (auction.status === 'CANCELLED') throw new BadRequestError('Aukcja została anulowana.');

    const bid = await prisma.bid.findUnique({ where: { id: bidId }, include: { dealer: true } });
    if (!bid || bid.auctionId !== id) throw new BadRequestError('Wskazana oferta nie należy do tej aukcji.');

    const updated = await prisma.auction.update({
      where: { id },
      data: { status: 'AWARDED', awardedBidId: bidId, awardedById: userId, awardedAt: new Date() },
    });

    // Powiadom zwycięzcę
    if (bid.dealer?.email) {
      const listing = await prisma.listing.findUnique({
        where: { id: auction.listingId },
        select: { marka: true, model: true, wersja: true },
      });
      sendMailAsync({
        to: bid.dealer.email,
        ...wonEmail(bid.dealer.fullName, vehicleLabel(listing), num(bid.amount) ?? 0, id),
      });
    }

    return updated;
  },

  /** Wystaw ponownie — restart zakończonej/anulowanej aukcji z tymi samymi parametrami.
   *  Tworzy nowy cykl licytacji (ta sama cena wywoławcza, postąpienie, anti-sniping,
   *  ten sam czas trwania), czyszcząc poprzednie, nierozstrzygnięte oferty. */
  async relist(id: string) {
    const auction = await prisma.auction.findUnique({ where: { id } });
    if (!auction) throw new NotFoundError('Nie znaleziono aukcji.');

    const eff = effectiveStatus(auction);
    if (eff === 'AWARDED') {
      throw new BadRequestError('Aukcja została rozstrzygnięta (ma zwycięzcę) — nie można wystawić ponownie.');
    }
    if (eff !== 'ENDED' && eff !== 'CANCELLED') {
      throw new BadRequestError('Wystawić ponownie można tylko zakończoną lub anulowaną aukcję.');
    }

    // Ten sam czas trwania co poprzednio (domyślnie 7 dni)
    const durationMs =
      auction.startAt && auction.endAt
        ? auction.endAt.getTime() - auction.startAt.getTime()
        : 7 * 24 * 60 * 60 * 1000;
    const now = new Date();
    const newEnd = new Date(now.getTime() + durationMs);

    await prisma.$transaction([
      // Zdejmij referencję do zwycięzcy zanim usuniemy oferty
      prisma.auction.update({
        where: { id },
        data: { awardedBidId: null, awardedById: null, awardedAt: null },
      }),
      prisma.bid.deleteMany({ where: { auctionId: id } }),
      prisma.auction.update({
        where: { id },
        data: { status: 'ACTIVE', startAt: now, endAt: newEnd },
      }),
    ]);

    // Upewnij się, że ogłoszenie jest opublikowane
    if (auction.listingId) {
      await prisma.listing.updateMany({
        where: { id: auction.listingId, status: 'ARCHIVED' },
        data: { status: 'PUBLISHED' },
      });
    }

    return prisma.auction.findUnique({ where: { id } });
  },

  /** Lista aukcji dla importera z podsumowaniem ofert. */
  async listForImporter(statusFilter?: string) {
    const auctions = await prisma.auction.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        listing: { select: listingCard },
        _count: { select: { bids: true } },
      },
    });
    const now = new Date();
    const rows = await Promise.all(
      auctions.map(async (a) => {
        const top = await highestBid(a.id);
        return {
          id: a.id,
          status: effectiveStatus(a, now),
          storedStatus: a.status,
          startAt: a.startAt,
          endAt: a.endAt,
          cenaWywolawcza: num(a.cenaWywolawcza),
          minPostapienie: num(a.minPostapienie),
          antiSnipingMinutes: a.antiSnipingMinutes,
          bidsCount: a._count.bids,
          currentHighest: top ? num(top.amount) : null,
          awardedBidId: a.awardedBidId,
          awardedAt: a.awardedAt,
          listing: {
            ...a.listing,
            cenaBrutto: num((a.listing as any).cenaBrutto),
            mainPhoto: (a.listing as any).photos?.[0]?.url ?? null,
          },
        };
      }),
    );
    if (statusFilter) return rows.filter((r) => r.status === statusFilter);
    return rows;
  },

  /** Szczegóły aukcji dla importera — pełne ogłoszenie + WSZYSTKIE oferty z danymi dealerów. */
  async getForImporter(id: string) {
    const auction = await prisma.auction.findUnique({
      where: { id },
      include: {
        listing: {
          include: {
            photos: { orderBy: [{ isMain: 'desc' }, { order: 'asc' }] },
            equipment: { include: { field: { include: { group: true } } } },
            damages: { orderBy: { order: 'asc' }, include: { photos: { orderBy: { order: 'asc' } } } },
          },
        },
        bids: {
          orderBy: [{ amount: 'desc' }, { createdAt: 'asc' }],
          include: { dealer: { select: { id: true, fullName: true, companyName: true, email: true, phone: true } } },
        },
      },
    });
    if (!auction) throw new NotFoundError('Nie znaleziono aukcji.');
    const now = new Date();
    return {
      ...auction,
      status: effectiveStatus(auction, now),
      storedStatus: auction.status,
      cenaWywolawcza: num(auction.cenaWywolawcza),
      minPostapienie: num(auction.minPostapienie),
      bids: auction.bids.map((b) => ({
        id: b.id,
        amount: num(b.amount),
        createdAt: b.createdAt,
        isAwarded: auction.awardedBidId === b.id,
        dealer: b.dealer,
      })),
    };
  },

  // ─────────────────────── DEALER ───────────────────────

  /** Lista aktywnych aukcji dla dealera (karty). */
  async liveForDealer(dealerId: string) {
    const auctions = await prisma.auction.findMany({
      where: { status: { in: ['ACTIVE', 'SCHEDULED'] } },
      orderBy: { endAt: 'asc' },
      include: { listing: { select: listingCard } },
    });
    const now = new Date();
    const result = [];
    for (const a of auctions) {
      const eff = effectiveStatus(a, now);
      if (eff !== 'ACTIVE') continue; // dealer widzi tylko trwające
      const top = await highestBid(a.id);
      const myTop = await prisma.bid.findFirst({
        where: { auctionId: a.id, dealerId },
        orderBy: { amount: 'desc' },
      });
      const currentHighest = top ? num(top.amount) : null;
      const min = num(a.minPostapienie) ?? 500;
      const minNextBid = currentHighest !== null
        ? currentHighest + min
        : num(a.cenaWywolawcza);
      result.push({
        id: a.id,
        status: eff,
        endAt: a.endAt,
        minPostapienie: min,
        currentHighest,
        minNextBid,
        myBestBid: myTop ? num(myTop.amount) : null,
        amILeading: !!(top && myTop && top.id === myTop.id),
        listing: {
          ...a.listing,
          cenaBrutto: num((a.listing as any).cenaBrutto),
          mainPhoto: (a.listing as any).photos?.[0]?.url ?? null,
        },
      });
    }
    return result;
  },

  /** Szczegóły aukcji dla dealera — pełne ogłoszenie + informacje hybrydowe (bez kwot innych dealerów). */
  async getForDealer(id: string, dealerId: string) {
    const auction = await prisma.auction.findUnique({
      where: { id },
      include: {
        listing: {
          include: {
            photos: { orderBy: [{ isMain: 'desc' }, { order: 'asc' }] },
            equipment: { include: { field: { include: { group: true } } } },
            damages: { orderBy: { order: 'asc' }, include: { photos: { orderBy: { order: 'asc' } } } },
          },
        },
      },
    });
    if (!auction) throw new NotFoundError('Nie znaleziono aukcji.');
    const now = new Date();
    const eff = effectiveStatus(auction, now);

    const top = await highestBid(auction.id);
    const myTop = await prisma.bid.findFirst({
      where: { auctionId: id, dealerId },
      orderBy: { amount: 'desc' },
    });
    const myBidsCount = await prisma.bid.count({ where: { auctionId: id, dealerId } });
    const currentHighest = top ? num(top.amount) : null;
    const min = num(auction.minPostapienie) ?? 500;
    const minNextBid = currentHighest !== null ? currentHighest + min : num(auction.cenaWywolawcza);

    // Czy TEN dealer wygrał (po rozstrzygnięciu)?
    let iWon: boolean | null = null;
    if (eff === 'AWARDED' && auction.awardedBidId) {
      const winning = await prisma.bid.findUnique({ where: { id: auction.awardedBidId } });
      iWon = winning?.dealerId === dealerId;
    }

    return {
      id: auction.id,
      status: eff,
      startAt: auction.startAt,
      endAt: auction.endAt,
      minPostapienie: min,
      antiSnipingMinutes: auction.antiSnipingMinutes,
      cenaWywolawcza: num(auction.cenaWywolawcza),
      currentHighest,
      minNextBid,
      myBestBid: myTop ? num(myTop.amount) : null,
      myBidsCount,
      amILeading: !!(top && myTop && top.id === myTop.id),
      iWon,
      listing: {
        ...auction.listing,
        cenaBrutto: num((auction.listing as any).cenaBrutto),
        cenaNetto: num((auction.listing as any).cenaNetto),
        vat: num((auction.listing as any).vat),
      },
    };
  },

  // ─────────────────────── SWEEPER ───────────────────────

  /** Aktualizuje w bazie statusy aukcji wg czasu (SCHEDULED→ACTIVE→ENDED). */
  async sweepStatuses() {
    const now = new Date();
    // SCHEDULED, których czas startu już nadszedł, a koniec jeszcze nie
    await prisma.auction.updateMany({
      where: { status: 'SCHEDULED', startAt: { lte: now }, endAt: { gt: now } },
      data: { status: 'ACTIVE' },
    });

    // Aukcje, które właśnie się kończą (przed zmianą statusu — do powiadomień)
    const ending = await prisma.auction.findMany({
      where: { status: { in: ['ACTIVE', 'SCHEDULED'] }, endAt: { lte: now } },
      select: { id: true, listingId: true },
    });

    // ACTIVE/SCHEDULED po czasie zakończenia → ENDED
    await prisma.auction.updateMany({
      where: { status: { in: ['ACTIVE', 'SCHEDULED'] }, endAt: { lte: now } },
      data: { status: 'ENDED' },
    });

    // Powiadom prowadzącego dealera o zakończeniu (jednorazowo — po zmianie na ENDED
    // te aukcje nie pojawią się w kolejnym sweepie)
    if (ending.length && isEmailConfigured()) {
      for (const a of ending) {
        const top = await prisma.bid.findFirst({
          where: { auctionId: a.id },
          orderBy: [{ amount: 'desc' }, { createdAt: 'asc' }],
          include: { dealer: true },
        });
        if (top?.dealer?.email) {
          const listing = await prisma.listing.findUnique({
            where: { id: a.listingId },
            select: { marka: true, model: true, wersja: true },
          });
          sendMailAsync({
            to: top.dealer.email,
            ...auctionEndedLeaderEmail(top.dealer.fullName, vehicleLabel(listing), num(top.amount) ?? 0, a.id),
          });
        }
      }
    }
  },
};
