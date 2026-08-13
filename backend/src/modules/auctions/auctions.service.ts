/**
 * Opis: Logika aukcji. Cykl życia (DRAFT→SCHEDULED→ACTIVE→ENDED→AWARDED),
 * model hybrydowy (dealer widzi tylko aktualnie najwyższą ofertę) oraz ręczne
 * rozstrzyganie przez importera. Kwoty w brutto.
 */
import { prisma } from '../../core/database/client.js';
import { NotFoundError, BadRequestError, ConflictError } from '../../core/exceptions/ApiError.js';
import { sendMailAsync, isEmailConfigured } from '../../core/email/mailer.js';
import {
  wonEmail, auctionEndedLeaderEmail, nowaAukcjaEmail, zapowiedzAukcjiEmail,
  type PozycjaZapowiedzi,
} from '../../core/email/templates.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { EventsService } from '../notifications/events.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { minNextBid as nextBidThreshold, normalizeStep, DEFAULT_STEP } from '../../core/utils/bidding.js';
import { visibilityFilter, canDealerSee, targetDealers, walidujMarki } from './targeting.js';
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
  // PREAUCTION jest sterowane ręcznie (importer sam decyduje, kiedy zapowiedź
  // staje się aukcją) — czas jej nie zmienia, mimo że aukcja ma już plannedAt.
  if (
    a.status === 'DRAFT' || a.status === 'PREAUCTION' || a.status === 'CANCELLED'
    || a.status === 'AWARDED' || a.status === 'ENDED'
  ) {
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

// ─────────────────────────────────────────────────────────────────────────────
// GRUPY MAILINGOWE — zapis kierowania i wysyłki
// ─────────────────────────────────────────────────────────────────────────────

/** Nadpisuje listę grup docelowych aukcji (pełne zastąpienie, nie dokładanie). */
async function zapiszKierowanie(auctionId: string, makeIds: string[]) {
  const poprawne = await walidujMarki(makeIds);
  await prisma.$transaction([
    prisma.auctionTargetMake.deleteMany({ where: { auctionId } }),
    prisma.auctionTargetMake.createMany({
      data: poprawne.map((makeId) => ({ auctionId, makeId })),
      skipDuplicates: true,
    }),
  ]);
  return poprawne;
}

/** Etykiety marek docelowych — do pokazania importerowi. */
async function etykietyGrup(auction: { targetAll: boolean; targetMakes?: { make?: { id: string; name: string } }[] }) {
  if (auction.targetAll) return [];
  return (auction.targetMakes ?? [])
    .map((t) => t.make)
    .filter(Boolean)
    .map((m) => ({ id: m!.id, name: m!.name }));
}

/**
 * Powiadomienie o starcie aukcji — e-mail + dzwonek w panelu, tylko do dealerów
 * z grup docelowych.
 *
 * Domyślnie jednorazowe: dziennik AuctionMailing chroni przed powtórką, gdy
 * sweeper zobaczy tę samą aukcję w kolejnym przebiegu. `force` używa „wystaw
 * ponownie" — tam nowy cykl licytacji naprawdę zasługuje na nowe powiadomienie.
 */
async function wyslijStartowe(auctionId: string, opts: { force?: boolean } = {}) {
  if (!opts.force) {
    const juz = await prisma.auctionMailing.findFirst({ where: { auctionId, kind: 'START' } });
    if (juz) return { recipients: 0, skipped: true };
  }

  const auction = await prisma.auction.findUnique({
    where: { id: auctionId },
    include: { listing: { select: { marka: true, model: true, wersja: true } } },
  });
  if (!auction) return { recipients: 0, skipped: true };

  const dealerzy = await targetDealers(auctionId);
  const vehicle = vehicleLabel(auction.listing);

  await NotificationsService.notifyMany(dealerzy.map((d) => d.id), {
    type: 'AUCTION_NEW',
    title: 'Nowa aukcja',
    body: `Ruszyła licytacja pojazdu „${vehicle}".`,
    auctionId,
  });

  if (isEmailConfigured()) {
    for (const d of dealerzy) {
      if (!d.email) continue;
      sendMailAsync({
        to: d.email,
        ...nowaAukcjaEmail(d.fullName, vehicle, auctionId, {
          cenaWywolawcza: num(auction.cenaWywolawcza),
          endAt: auction.endAt,
        }),
      });
    }
  }

  await prisma.auctionMailing.create({
    data: { auctionId, kind: 'START', threshold: 0, recipients: dealerzy.length },
  });
  return { recipients: dealerzy.length, skipped: false };
}

/** Progi wysyłki zapowiedzi (dni przed planowaną datą), malejąco. */
async function progiZapowiedzi(): Promise<number[]> {
  const raw = await SettingsService.getPreAuctionReportDays();
  const progi = raw
    .split(',')
    .map((s) => parseInt(s.trim(), 10))
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 3650);
  return [...new Set(progi)].sort((a, b) => b - a);
}

/** Ile pełnych dni zostało do daty (w górę — „za 0,5 dnia" to nadal jutro). */
function dniDo(data: Date, now: Date): number {
  return Math.ceil((data.getTime() - now.getTime()) / 86_400_000);
}

type PrzedaukcjaDoWysylki = {
  id: string;
  plannedAt: Date | null;
  cenaWywolawcza: any;
  listing: { marka: string; model: string; wersja: string | null; rokProdukcji: number | null; przebieg: number | null } | null;
};

/**
 * Wysyła zapowiedź o wskazanych przedaukcjach.
 *
 * Grupujemy po dealerze, nie po pojeździe: dealer zapisany na trzy marki dostaje
 * jeden e-mail z trzema pozycjami zamiast trzech osobnych wiadomości.
 */
async function wyslijZapowiedzi(
  przedaukcje: PrzedaukcjaDoWysylki[],
  kind: 'PREAUCTION' | 'MANUAL',
  threshold: number,
  actorId: string | null,
) {
  const now = new Date();
  // dealerId -> { dane dealera, pozycje }
  const wg = new Map<string, { dealer: { id: string; email: string; fullName: string }; pozycje: PozycjaZapowiedzi[] }>();
  const objete = new Map<string, number>(); // auctionId -> liczba odbiorców

  for (const a of przedaukcje) {
    const dealerzy = await targetDealers(a.id);
    objete.set(a.id, dealerzy.length);
    const pozycja: PozycjaZapowiedzi = {
      vehicle: vehicleLabel(a.listing),
      rokProdukcji: a.listing?.rokProdukcji ?? null,
      przebieg: a.listing?.przebieg ?? null,
      plannedAt: a.plannedAt,
      cenaWywolawcza: num(a.cenaWywolawcza),
    };
    for (const d of dealerzy) {
      const wpis = wg.get(d.id) ?? { dealer: d, pozycje: [] };
      wpis.pozycje.push(pozycja);
      wg.set(d.id, wpis);
    }

    // Powiadomienie w aplikacji — jedno na pojazd, żeby dzwonek prowadził do konkretu
    const kiedy = a.plannedAt ? a.plannedAt.toLocaleDateString('pl-PL') : 'termin do potwierdzenia';
    await NotificationsService.notifyMany(dealerzy.map((d) => d.id), {
      type: 'PREAUCTION_ANNOUNCED',
      title: 'Planowana aukcja',
      body: `„${pozycja.vehicle}" — planowany termin: ${kiedy}.`,
      auctionId: a.id,
    });
  }

  if (isEmailConfigured()) {
    for (const { dealer, pozycje } of wg.values()) {
      if (!dealer.email) continue;
      // Sortujemy po dacie — dealer czyta listę od najbliższego terminu
      const posortowane = [...pozycje].sort(
        (x, y) => (x.plannedAt?.getTime() ?? Infinity) - (y.plannedAt?.getTime() ?? Infinity),
      );
      sendMailAsync({ to: dealer.email, ...zapowiedzAukcjiEmail(dealer.fullName, posortowane, now) });
    }
  }

  // Dziennik — osobny wpis na każdą przedaukcję, żeby próg nie wystrzelił drugi raz
  for (const a of przedaukcje) {
    await prisma.auctionMailing.create({
      data: { auctionId: a.id, kind, threshold, recipients: objete.get(a.id) ?? 0, actorId },
    });
    await EventsService.log(a.id, {
      type: 'PREAUCTION_REPORT',
      message: kind === 'MANUAL'
        ? `Wysłano zapowiedź ręcznie (${objete.get(a.id) ?? 0} dealerów)`
        : `Wysłano zapowiedź automatycznie — próg ${threshold} dni (${objete.get(a.id) ?? 0} dealerów)`,
      actorId,
    });
  }

  return { auctions: przedaukcje.length, dealers: wg.size };
}

/** Dane przedaukcji potrzebne do złożenia zapowiedzi. */
const przedaukcjaInclude = {
  listing: { select: { marka: true, model: true, wersja: true, rokProdukcji: true, przebieg: true } },
} as const;

export const AuctionsService = {
  // ─────────────────────── IMPORTER ───────────────────────

  async create(input: CreateAuctionInput) {
    const listing = await prisma.listing.findUnique({ where: { id: input.listingId }, include: { auction: true } });
    if (!listing) throw new NotFoundError('Nie znaleziono ogłoszenia.');
    if (listing.auction) throw new ConflictError('To ogłoszenie ma już aukcję.');

    const now = new Date();
    let status: any = 'DRAFT';
    if (input.preAuction) {
      // Przedaukcja: zapowiedź z orientacyjnym terminem. Harmonogram licytacji
      // (startAt/endAt) można uzupełnić później — dopiero on ją uruchamia.
      status = 'PREAUCTION';
    } else if (input.startAt && input.endAt) {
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
        plannedAt: input.plannedAt ?? null,
        cenaWywolawcza: input.cenaWywolawcza ?? null,
        minPostapienie: input.minPostapienie ?? DEFAULT_STEP,
        antiSnipingMinutes: input.antiSnipingMinutes ?? 5,
        targetAll: input.targetAll ?? true,
      },
    });
    if (input.targetAll === false) {
      await zapiszKierowanie(created.id, input.targetMakeIds ?? []);
    }

    const opisGrup = input.targetAll === false
      ? `grupy: ${(input.targetMakeIds ?? []).length}`
      : 'dla wszystkich dealerów';
    await EventsService.log(created.id, {
      type: 'CREATED',
      message: `Utworzono ${status === 'PREAUCTION' ? 'przedaukcję' : 'aukcję'} (status: ${status}, ${opisGrup})`,
    });

    // Aukcja, która od razu przyjmuje oferty, od razu też jest ogłaszana.
    // Zaplanowana czeka na sweepera — dealer i tak zobaczy ją dopiero po starcie.
    if (status === 'ACTIVE') {
      try { await wyslijStartowe(created.id); } catch { /* powiadomienia pomocnicze */ }
    }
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
    // Kierowanie do grup zapisujemy tylko wtedy, gdy przyszło w żądaniu — inaczej
    // edycja samego harmonogramu kasowałaby ustawione wcześniej grupy.
    if (input.targetAll !== undefined) {
      if (input.targetAll) {
        await prisma.auctionTargetMake.deleteMany({ where: { auctionId: id } });
      } else {
        await zapiszKierowanie(id, input.targetMakeIds ?? []);
      }
    } else if (input.targetMakeIds !== undefined && !auction.targetAll) {
      await zapiszKierowanie(id, input.targetMakeIds);
    }

    return prisma.auction.update({
      where: { id },
      data: {
        startAt: input.startAt ?? undefined,
        endAt: input.endAt ?? undefined,
        plannedAt: input.plannedAt ?? undefined,
        cenaWywolawcza: input.cenaWywolawcza ?? undefined,
        minPostapienie: input.minPostapienie ?? undefined,
        antiSnipingMinutes: input.antiSnipingMinutes ?? undefined,
        targetAll: input.targetAll ?? undefined,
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
    if (!auction.startAt || !auction.endAt) {
      throw new BadRequestError(
        auction.status === 'PREAUCTION'
          ? 'Przedaukcja nie ma jeszcze harmonogramu — ustaw datę startu i zakończenia, aby ją uruchomić.'
          : 'Ustaw datę startu i zakończenia przed uruchomieniem.',
      );
    }
    const now = new Date();
    if (auction.endAt <= now) throw new BadRequestError('Data zakończenia już minęła.');
    const status = auction.startAt <= now ? 'ACTIVE' : 'SCHEDULED';
    const zZapowiedzi = auction.status === 'PREAUCTION';
    const updated = await prisma.auction.update({ where: { id }, data: { status } });
    await EventsService.log(id, {
      type: 'STARTED',
      message: zZapowiedzi ? 'Zapowiedź zamieniona w aukcję — licytacja rozpoczęta' : 'Aukcja rozpoczęta',
    });
    if (status === 'ACTIVE') {
      try { await wyslijStartowe(id); } catch { /* powiadomienia pomocnicze */ }
    }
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
      // Nowy cykl licytacji ogłaszamy całej grupie docelowej, nie tylko dawnym
      // uczestnikom — poprzednio aukcja mogła nie zebrać ofert właśnie dlatego,
      // że trafiła w zły moment.
      await wyslijStartowe(id, { force: true });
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
        targetMakes: { include: { make: { select: { id: true, name: true } } } },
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
          plannedAt: a.plannedAt,
          targetAll: a.targetAll,
          targetMakes: await etykietyGrup(a),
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
        targetMakes: { include: { make: { select: { id: true, name: true } } } },
        mailings: { orderBy: { sentAt: 'desc' } },
        bids: {
          orderBy: [{ amount: 'desc' }, { createdAt: 'asc' }],
          include: { dealer: { select: { id: true, fullName: true, companyName: true, email: true, phone: true } } },
        },
      },
    });
    if (!auction) throw new NotFoundError('Nie znaleziono aukcji.');
    const now = new Date();
    // Ilu dealerów obejmie kolejna wysyłka — importer widzi to, zanim kliknie
    // „wyślij", bo aukcja skierowana do marki bez zapisanych dealerów nie trafi
    // do nikogo, a bez tej liczby wygląda tak samo jak każda inna.
    const zasieg = (await targetDealers(auction.id)).length;
    return {
      ...auction,
      status: effectiveStatus(auction, now),
      storedStatus: auction.status,
      cenaWywolawcza: num(auction.cenaWywolawcza),
      minPostapienie: num(auction.minPostapienie),
      targetMakes: await etykietyGrup(auction),
      targetDealersCount: zasieg,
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

  /** Lista aktywnych aukcji dla dealera (karty) — tylko z jego grup mailingowych. */
  async liveForDealer(dealerId: string) {
    const auctions = await prisma.auction.findMany({
      where: {
        status: { in: ['ACTIVE', 'SCHEDULED'] },
        ...(await visibilityFilter(dealerId)),
      },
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

    /**
     * Grupy mailingowe. Aukcja skierowana do wybranych marek nie jest dla dealera
     * spoza tych grup — także wtedy, gdy trwa i zna jej adres. Wyjątkiem jest
     * dealer, który zdążył już w niej licytować (grupy mogły zostać zawężone po
     * fakcie); odcięcie go od własnych ofert byłoby gorsze niż pokazanie aukcji.
     */
    if (myBidsCount === 0 && !(await canDealerSee(id, dealerId))) {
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

  // ─────────────────────── PRZEDAUKCJE (ZAPOWIEDZI) ───────────────────────

  /**
   * Zapowiedzi widoczne dla dealera — pojazdy planowane do wystawienia.
   *
   * Świadomie bez ceny wywoławczej i VIN-u: to jeszcze nie oferta, tylko sygnał,
   * że warto zaplanować budżet. Pełne dane dealer zobaczy, gdy aukcja ruszy.
   */
  async announcementsForDealer(dealerId: string) {
    const auctions = await prisma.auction.findMany({
      where: { status: 'PREAUCTION', ...(await visibilityFilter(dealerId)) },
      orderBy: [{ plannedAt: 'asc' }, { createdAt: 'desc' }],
      include: { listing: { select: listingCardForDealer } },
    });
    return auctions.map((a) => ({
      id: a.id,
      plannedAt: a.plannedAt,
      listing: {
        ...a.listing,
        mainPhoto: (a.listing as any).photos?.[0]?.url ?? null,
      },
    }));
  },

  /** Lista przedaukcji dla importera (do panelu zapowiedzi). */
  async preAuctionsForImporter() {
    const auctions = await prisma.auction.findMany({
      where: { status: 'PREAUCTION' },
      orderBy: [{ plannedAt: 'asc' }, { createdAt: 'desc' }],
      include: {
        listing: { select: listingCardForImporter },
        targetMakes: { include: { make: { select: { id: true, name: true } } } },
        mailings: { orderBy: { sentAt: 'desc' }, take: 1 },
      },
    });
    return Promise.all(
      auctions.map(async (a) => ({
        id: a.id,
        plannedAt: a.plannedAt,
        targetAll: a.targetAll,
        targetMakes: await etykietyGrup(a),
        targetDealersCount: (await targetDealers(a.id)).length,
        lastMailingAt: a.mailings[0]?.sentAt ?? null,
        cenaWywolawcza: num(a.cenaWywolawcza),
        listing: {
          ...a.listing,
          cenaBrutto: num((a.listing as any).cenaBrutto),
          mainPhoto: (a.listing as any).photos?.[0]?.url ?? null,
        },
      })),
    );
  },

  /** Ręczna wysyłka zapowiedzi dla wskazanych przedaukcji („wyślij raport teraz"). */
  async sendPreAuctionReport(auctionIds: string[], actorId: string) {
    const przedaukcje = await prisma.auction.findMany({
      where: { id: { in: auctionIds }, status: 'PREAUCTION' },
      include: przedaukcjaInclude,
    });
    if (!przedaukcje.length) {
      throw new BadRequestError('Nie znaleziono przedaukcji do wysłania (mogły już zostać uruchomione).');
    }
    return wyslijZapowiedzi(przedaukcje, 'MANUAL', 0, actorId);
  },

  /**
   * Automatyczne zapowiedzi — wysyłka w skonfigurowanych progach przed planowaną datą.
   *
   * Próg „odpala się" raz, w paśmie między nim a progiem bliższym: dla progów
   * 60 i 30 dni zapowiedź 60-dniowa idzie, gdy do terminu jest 31–60 dni, a
   * 30-dniowa — gdy 30 lub mniej. Bez tego pasma przedaukcja dodana na 20 dni
   * przed terminem wysłałaby od razu obie zapowiedzi, jedną po drugiej.
   */
  async sweepPreAuctionReports() {
    const progi = await progiZapowiedzi();
    if (!progi.length) return;

    const now = new Date();
    const przedaukcje = await prisma.auction.findMany({
      where: { status: 'PREAUCTION', plannedAt: { not: null } },
      include: { ...przedaukcjaInclude, mailings: { where: { kind: 'PREAUCTION' } } },
    });
    if (!przedaukcje.length) return;

    // auctionId pogrupowane wg progu, który ma teraz wystrzelić
    const doWysylki = new Map<number, typeof przedaukcje>();
    for (const a of przedaukcje) {
      const dni = dniDo(a.plannedAt!, now);
      // Najbliższy (najmniejszy) próg, który już objął tę datę
      const prog = [...progi].reverse().find((p) => p >= dni);
      if (prog === undefined) continue; // termin jeszcze poza wszystkimi progami
      if (a.mailings.some((m) => m.threshold === prog)) continue; // ten próg już poszedł
      const lista = doWysylki.get(prog) ?? [];
      lista.push(a);
      doWysylki.set(prog, lista);
    }

    for (const [prog, lista] of doWysylki) {
      await wyslijZapowiedzi(lista, 'PREAUCTION', prog, null);
    }
  },

  // ─────────────────────── SWEEPER ───────────────────────

  /** Aktualizuje w bazie statusy aukcji wg czasu (SCHEDULED→ACTIVE→ENDED). */
  async sweepStatuses() {
    const now = new Date();
    // SCHEDULED, których czas startu już nadszedł, a koniec jeszcze nie.
    // Identyfikatory zbieramy przed zmianą statusu — po niej nie da się już
    // odróżnić aukcji, która właśnie ruszyła, od takiej, która trwa od godziny,
    // a to o tej pierwszej trzeba powiadomić dealerów.
    const startujace = await prisma.auction.findMany({
      where: { status: 'SCHEDULED', startAt: { lte: now }, endAt: { gt: now } },
      select: { id: true },
    });
    await prisma.auction.updateMany({
      where: { status: 'SCHEDULED', startAt: { lte: now }, endAt: { gt: now } },
      data: { status: 'ACTIVE' },
    });
    for (const a of startujace) {
      try {
        await EventsService.log(a.id, { type: 'STARTED', message: 'Aukcja rozpoczęta (harmonogram)' });
        await wyslijStartowe(a.id);
      } catch {
        /* powiadomienia pomocnicze */
      }
    }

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
