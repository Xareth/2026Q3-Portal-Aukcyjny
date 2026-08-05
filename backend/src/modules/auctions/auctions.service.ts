/**
 * Opis: Logika aukcji. Cykl życia (DRAFT→SCHEDULED→ACTIVE→ENDED→AWARDED),
 * model hybrydowy (dealer widzi tylko aktualnie najwyższą ofertę) oraz ręczne
 * rozstrzyganie przez importera. Kwoty w brutto.
 */
import { prisma } from '../../core/database/client.js';
import { NotFoundError, BadRequestError, ConflictError } from '../../core/exceptions/ApiError.js';
import { sendMailAsync, isEmailConfigured } from '../../core/email/mailer.js';
import { wonEmail, auctionEndedLeaderEmail } from '../../core/email/templates.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { EventsService } from '../notifications/events.service.js';
import { minNextBid as nextBidThreshold, normalizeStep, DEFAULT_STEP } from '../../core/utils/bidding.js';
import type { CreateAuctionInput, UpdateAuctionInput } from './auctions.schemas.js';

/** Distinct id dealerów, którzy złożyli oferty w danej aukcji. */
async function participantIds(auctionId: string): Promise<string[]> {
  const rows = await prisma.bid.findMany({ where: { auctionId }, distinct: ['dealerId'], select: { dealerId: true } });
  return rows.map((r) => r.dealerId);
}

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

/**
 * Karta pojazdu na liście dealera. Świadomie BEZ pełnego VIN-u i ceny zakupu
 * importera — to dane, których dealer nie potrzebuje do licytacji, a które przed
 * rozstrzygnięciem aukcji ujawniałyby zbyt wiele.
 */
const listingCardForDealer = {
  id: true, marka: true, model: true, wersja: true, rokProdukcji: true,
  przebieg: true, rodzajPaliwa: true, skrzyniaRodzaj: true, moc: true,
  photos: { where: { isMain: true }, take: 1, select: { url: true } },
} as const;

/** Karta pojazdu dla importera — pełne dane własnego towaru. */
const listingCardForImporter = {
  ...listingCardForDealer,
  vin: true, cenaBrutto: true,
} as const;

/** VIN skrócony do ostatnich 6 znaków — pozwala rozróżnić egzemplarz, nie identyfikując go. */
export function maskVin(vin?: string | null): string | null {
  if (!vin) return null;
  // Krótkie wartości (dane sprzed walidacji) też maskujemy — inaczej jedyne VIN-y
  // pokazywane w całości byłyby akurat te niepoprawne.
  if (vin.length <= 6) return '•'.repeat(vin.length);
  return `${'•'.repeat(vin.length - 6)}${vin.slice(-6)}`;
}

/**
 * Ogłoszenie w wersji dla dealera.
 *
 * Przed rozstrzygnięciem aukcji dealer nie widzi pełnego VIN-u, numeru rejestracyjnego
 * ani cen zakupu importera — to dane, które nie są potrzebne do licytacji. Po wygraniu
 * aukcji zwracamy komplet, bo są potrzebne do dokumentów.
 */
function listingForDealer(listing: any, revealFull: boolean) {
  if (revealFull) {
    return {
      ...listing,
      cenaBrutto: num(listing.cenaBrutto),
      cenaNetto: num(listing.cenaNetto),
      vat: num(listing.vat),
    };
  }
  const {
    vin, numerRejestracyjny, cenaNetto, cenaBrutto, vat, vatStawka, rodzajZakupu,
    createdById, ...rest
  } = listing;
  return { ...rest, vin: maskVin(vin) };
}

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

    const created = await prisma.auction.create({
      data: {
        listingId: input.listingId,
        status,
        startAt: input.startAt ?? null,
        endAt: input.endAt ?? null,
        cenaWywolawcza: input.cenaWywolawcza ?? null,
        minPostapienie: input.minPostapienie ?? DEFAULT_STEP,
        antiSnipingMinutes: input.antiSnipingMinutes ?? 5,
      },
    });
    await EventsService.log(created.id, { type: 'CREATED', message: `Utworzono aukcję (status: ${status})` });
    return created;
  },

  async update(id: string, input: UpdateAuctionInput) {
    const auction = await prisma.auction.findUnique({ where: { id } });
    if (!auction) throw new NotFoundError('Nie znaleziono aukcji.');
    if (['AWARDED', 'CANCELLED'].includes(auction.status)) {
      throw new BadRequestError('Nie można edytować rozstrzygniętej lub anulowanej aukcji.');
    }
    // Porównujemy wartości DOCELOWE (nowe albo dotychczasowe), a nie tylko te,
    // które akurat przyszły w żądaniu — inaczej wysłanie samego endAt pozwalało
    // ustawić zakończenie przed startem.
    const docelowyStart = input.startAt ?? auction.startAt;
    const docelowyKoniec = input.endAt ?? auction.endAt;
    if (docelowyStart && docelowyKoniec && docelowyKoniec <= docelowyStart) {
      throw new BadRequestError('Zakończenie musi być późniejsze niż start.');
    }
    // Zakończona aukcja z datą przesuniętą w przyszłość zostawała w statusie ENDED
    // i cicho nie przyjmowała ofert mimo komunikatu o powodzeniu.
    if (auction.status === 'ENDED' && docelowyKoniec && docelowyKoniec > new Date()) {
      throw new BadRequestError('Aukcja jest zakończona — aby wznowić licytację, użyj „wystaw ponownie".');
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
    // Bez tej straży „uruchom" wskrzeszało aukcję anulowaną albo rozstrzygniętą,
    // zostawiając w niej dawnego zwycięzcę (awardedBidId) i pozwalając rozstrzygnąć ją drugi raz.
    if (auction.status === 'AWARDED') {
      throw new BadRequestError('Aukcja jest rozstrzygnięta — użyj „wystaw ponownie", aby rozpocząć nowy cykl.');
    }
    if (auction.status === 'CANCELLED') {
      throw new BadRequestError('Aukcja jest anulowana — użyj „wystaw ponownie", aby rozpocząć nowy cykl.');
    }
    if (auction.status === 'ACTIVE') throw new BadRequestError('Aukcja już trwa.');
    if (!auction.startAt || !auction.endAt) throw new BadRequestError('Ustaw datę startu i zakończenia przed uruchomieniem.');
    const now = new Date();
    if (auction.endAt <= now) throw new BadRequestError('Data zakończenia już minęła.');
    const status = auction.startAt <= now ? 'ACTIVE' : 'SCHEDULED';
    const updated = await prisma.auction.update({ where: { id }, data: { status } });
    await EventsService.log(id, { type: 'STARTED', message: 'Aukcja rozpoczęta' });
    return updated;
  },

  async cancel(id: string) {
    const auction = await prisma.auction.findUnique({ where: { id } });
    if (!auction) throw new NotFoundError('Nie znaleziono aukcji.');
    if (auction.status === 'AWARDED') throw new BadRequestError('Nie można anulować rozstrzygniętej aukcji.');
    const updated = await prisma.auction.update({ where: { id }, data: { status: 'CANCELLED' } });
    try {
      const listing = await prisma.listing.findUnique({
        where: { id: auction.listingId },
        select: { marka: true, model: true, wersja: true },
      });
      const vehicle = vehicleLabel(listing);
      await EventsService.log(id, { type: 'CANCELLED', message: 'Aukcja anulowana' });
      await NotificationsService.notifyMany(await participantIds(id), {
        type: 'AUCTION_CANCELLED',
        title: 'Aukcja anulowana',
        body: `Aukcja „${vehicle}" została anulowana.`,
        auctionId: id,
      });
    } catch {
      /* powiadomienia pomocnicze */
    }
    return updated;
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

    const listing = await prisma.listing.findUnique({
      where: { id: auction.listingId },
      select: { marka: true, model: true, wersja: true },
    });
    const vehicle = vehicleLabel(listing);
    const kwota = (num(bid.amount) ?? 0).toLocaleString('pl-PL');

    // Powiadom zwycięzcę e-mailem
    if (bid.dealer?.email) {
      sendMailAsync({ to: bid.dealer.email, ...wonEmail(bid.dealer.fullName, vehicle, num(bid.amount) ?? 0, id) });
    }

    // Historia + powiadomienia w aplikacji
    try {
      const winnerLabel = bid.dealer?.companyName || bid.dealer?.fullName || 'dealer';
      await EventsService.log(id, {
        type: 'AWARDED',
        message: `Rozstrzygnięto — zwycięzca: ${winnerLabel} (${kwota} zł)`,
        amount: num(bid.amount),
        actorId: userId,
      });
      await NotificationsService.notify(bid.dealerId, {
        type: 'AUCTION_WON',
        title: 'Wygrałeś aukcję!',
        body: `Twoja oferta ${kwota} zł na „${vehicle}" została wybrana.`,
        auctionId: id,
      });
      const others = (await participantIds(id)).filter((d) => d !== bid.dealerId);
      await NotificationsService.notifyMany(others, {
        type: 'AUCTION_LOST',
        title: 'Aukcja rozstrzygnięta',
        body: `Aukcja „${vehicle}" została rozstrzygnięta — wybrano inną ofertę.`,
        auctionId: id,
      });
    } catch {
      /* powiadomienia pomocnicze */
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
    const TYDZIEN_MS = 7 * 24 * 60 * 60 * 1000;
    const poprzedniCzas =
      auction.startAt && auction.endAt
        ? auction.endAt.getTime() - auction.startAt.getTime()
        : TYDZIEN_MS;
    // Poprzedni cykl mógł mieć zerowy lub ujemny czas trwania (daty poprawiane
    // ręcznie). Przepisanie go dałoby aukcję zakończoną w chwili wystawienia.
    const durationMs = poprzedniCzas >= 60_000 ? poprzedniCzas : TYDZIEN_MS;
    const now = new Date();
    const newEnd = new Date(now.getTime() + durationMs);

    // Uczestnicy poprzedniego cyklu — zanim usuniemy oferty (do powiadomienia o wznowieniu)
    const prevParticipants = await participantIds(id);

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

    try {
      const listing = await prisma.listing.findUnique({
        where: { id: auction.listingId },
        select: { marka: true, model: true, wersja: true },
      });
      const vehicle = vehicleLabel(listing);
      await EventsService.log(id, {
        type: 'RELISTED',
        message: `Wystawiono ponownie — nowy koniec ${newEnd.toLocaleString('pl-PL')}`,
      });
      await NotificationsService.notifyMany(prevParticipants, {
        type: 'AUCTION_RELISTED',
        title: 'Aukcja wystawiona ponownie',
        body: `Aukcja „${vehicle}" została wznowiona — możesz licytować ponownie.`,
        auctionId: id,
      });
    } catch {
      /* powiadomienia pomocnicze */
    }

    return prisma.auction.findUnique({ where: { id } });
  },

  /** Lista aukcji dla importera z podsumowaniem ofert. */
  async listForImporter(statusFilter?: string) {
    const auctions = await prisma.auction.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        listing: { select: listingCardForImporter },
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
            attachments: { orderBy: { order: 'asc' } },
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
      include: { listing: { select: listingCardForDealer } },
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
      // Znormalizowane, bo tę wartość pokazujemy dealerowi — surowe 0 z bazy
      // oznaczałoby „postąpienie 0 zł" przy progu wyższym o pełne 500.
      const min = normalizeStep(num(a.minPostapienie));
      const minNextBid = nextBidThreshold(num(a.cenaWywolawcza), min, currentHighest);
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
            attachments: { orderBy: { order: 'asc' } },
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

    /**
     * Widoczność. Dealer ma prawo zobaczyć aukcję trwającą (jest na jego liście)
     * albo taką, w której sam brał udział — do wglądu w wynik. Aukcje w
     * przygotowaniu (DRAFT), zaplanowane i anulowane bez jego udziału nie są dla
     * niego, mimo że identyfikator mógł poznać wcześniej. Zwracamy 404, żeby nie
     * potwierdzać istnienia zasobu.
     */
    if (eff !== 'ACTIVE' && myBidsCount === 0) {
      throw new NotFoundError('Nie znaleziono aukcji.');
    }
    const currentHighest = top ? num(top.amount) : null;
    const min = normalizeStep(num(auction.minPostapienie));
    const minNextBid = nextBidThreshold(num(auction.cenaWywolawcza), min, currentHighest);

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
      listing: listingForDealer(auction.listing, iWon === true),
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

    // Po zakończeniu (jednorazowo — te aukcje nie pojawią się w kolejnym sweepie):
    // historia + powiadomienia w aplikacji dla importera i lidera + e-mail do lidera.
    if (ending.length) {
      const staff = await NotificationsService.importerStaffIds();
      for (const a of ending) {
        try {
          const top = await prisma.bid.findFirst({
            where: { auctionId: a.id },
            orderBy: [{ amount: 'desc' }, { createdAt: 'asc' }],
            include: { dealer: true },
          });
          const listing = await prisma.listing.findUnique({
            where: { id: a.listingId },
            select: { marka: true, model: true, wersja: true },
          });
          const vehicle = vehicleLabel(listing);

          await EventsService.log(a.id, {
            type: 'ENDED',
            message: top
              ? `Aukcja zakończona — najwyższa oferta ${(num(top.amount) ?? 0).toLocaleString('pl-PL')} zł`
              : 'Aukcja zakończona — brak ofert',
          });

          await NotificationsService.notifyMany(staff, {
            type: 'AUCTION_ENDED',
            title: 'Aukcja zakończona',
            body: top ? `„${vehicle}" — do rozstrzygnięcia` : `„${vehicle}" — zakończona, brak ofert`,
            auctionId: a.id,
          });

          if (top?.dealer) {
            await NotificationsService.notify(top.dealerId, {
              type: 'AUCTION_ENDED',
              title: 'Aukcja zakończona',
              body: `Aukcja „${vehicle}" zakończona — prowadzisz. Czekaj na decyzję importera.`,
              auctionId: a.id,
            });
            if (top.dealer.email && isEmailConfigured()) {
              sendMailAsync({
                to: top.dealer.email,
                ...auctionEndedLeaderEmail(top.dealer.fullName, vehicle, num(top.amount) ?? 0, a.id),
              });
            }
          }
        } catch {
          /* powiadomienia pomocnicze */
        }
      }
    }
  },
};
