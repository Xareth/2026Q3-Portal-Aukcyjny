/**
 * Opis: CRUD ogłoszeń pojazdów wraz z wartościami wyposażenia. Warstwa importera.
 */
import fs from 'fs';
import path from 'path';
import { prisma } from '../../core/database/client.js';
import { NotFoundError, BadRequestError, ConflictError } from '../../core/exceptions/ApiError.js';
import { effectiveStatus } from '../auctions/auctions.service.js';
import { logAuctionChangeForListing } from '../../core/utils/auctionActivity.js';
import { listingUploadDir, attachmentDir, damageUploadDir, UPLOADS_DIR } from '../../core/utils/uploads.js';
import type { CreateListingInput, UpdateListingInput } from './listings.schemas.js';

type EquipmentValue = { fieldId: string; value: string };
type Actor = { id?: string | null; name?: string | null };

// Pola blokowane do edycji podczas TRWAJĄCEJ aukcji (identyfikacja pojazdu + cena).
const LOCKED_DURING_ACTIVE = new Set([
  'vin', 'marka', 'model', 'rokProdukcji', 'przebieg',
  'rodzajZakupu', 'cenaNetto', 'cenaBrutto', 'vat', 'vatStawka',
]);

const FIELD_LABELS: Record<string, string> = {
  vin: 'VIN', numerRejestracyjny: 'Nr rejestracyjny', rokProdukcji: 'Rok produkcji',
  marka: 'Marka', model: 'Model', wersja: 'Wersja', nadwozie: 'Nadwozie', segment: 'Segment',
  dataRejestracji: 'Data rejestracji', data1stRejestracji: 'Data 1. rejestracji', przebieg: 'Przebieg',
  silnikPojemnosc: 'Pojemność silnika', silnikNazwa: 'Nazwa silnika', moc: 'Moc', rodzajPaliwa: 'Rodzaj paliwa',
  skrzyniaRodzaj: 'Skrzynia', skrzyniaNazwa: 'Nazwa skrzyni', naped: 'Napęd',
  kolorZewnetrzny: 'Kolor zewnętrzny', kolorNazwa: 'Nazwa koloru', tapicerkaRodzaj: 'Tapicerka', tapicerkaNazwa: 'Nazwa tapicerki',
  kola: 'Koła', kolaSezon: 'Sezon opon', liczbaMiejsc: 'Liczba miejsc', liczbaDrzwi: 'Liczba drzwi',
  stanBaterii: 'Stan baterii', pojemnoscBaterii: 'Pojemność baterii', rodzajBaterii: 'Rodzaj baterii',
  rodzajZakupu: 'Rodzaj zakupu', cenaNetto: 'Cena netto', cenaBrutto: 'Cena brutto', vat: 'VAT', vatStawka: 'Stawka VAT',
  czyPowypadkowy: 'Powypadkowy', opis: 'Opis',
};

function fieldLabel(k: string): string {
  return FIELD_LABELS[k] || k;
}

/** Klucz porównawczy pola (obsługa dat i liczb). */
function cmpKey(v: any): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s.slice(0, 10);
  return s.trim();
}

function fieldsEqual(a: any, b: any): boolean {
  const na = Number(a), nb = Number(b);
  if (a !== null && a !== undefined && a !== '' && b !== null && b !== undefined && b !== '' &&
      !(a instanceof Date) && !(b instanceof Date) && !Number.isNaN(na) && !Number.isNaN(nb)) {
    return na === nb;
  }
  return cmpKey(a) === cmpKey(b);
}

/** Klucze pól pojazdu, które faktycznie się zmieniły. */
function changedFields(existing: any, vehicle: Record<string, any>): string[] {
  const out: string[] = [];
  for (const k of Object.keys(vehicle)) {
    if (k === 'equipment') continue;
    if (!fieldsEqual(existing[k], vehicle[k])) out.push(k);
  }
  return out;
}

/** Rozdziela dane pojazdu od tablicy wyposażenia. */
function splitInput(input: CreateListingInput | UpdateListingInput) {
  const { equipment, ...vehicle } = input as any;
  return { equipment: equipment as EquipmentValue[] | undefined, vehicle };
}

/** Konwersja Prisma.Decimal → number|null. */
function num(d: any): number | null {
  if (d === null || d === undefined) return null;
  return typeof d === 'number' ? d : Number(d.toString());
}

// ── Lejek: jeden proces od szkicu ogłoszenia do rozstrzygnięcia aukcji.
// Etap wiersza wynika z (status ogłoszenia + efektywny status aukcji).
// Niższa ranga = wyżej na liście: nierozstrzygnięte/trwające na górze,
// przygotowane niżej, zamknięte na dole.
const STAGE_RANK: Record<string, number> = {
  ENDED: 10,      // aukcja zakończona czasowo — czeka na decyzję importera
  ACTIVE: 20,     // trwa licytacja
  SCHEDULED: 30,  // zaplanowana
  PREAUCTION: 35, // przedaukcja (zapowiedź) — termin orientacyjny, bez licytacji
  READY: 40,      // ogłoszenie opublikowane, gotowe do wystawienia (brak/DRAFT aukcji)
  DRAFT: 50,      // szkic ogłoszenia
  AWARDED: 60,    // rozstrzygnięta
  CANCELLED: 70,  // anulowana
  ARCHIVED: 80,   // zarchiwizowane
};

/** Etap wiersza w lejku na podstawie statusu ogłoszenia i efektywnego statusu aukcji. */
function deriveStage(listingStatus: string, eff: string | null): string {
  if (eff) {
    if (
      eff === 'ENDED' || eff === 'ACTIVE' || eff === 'SCHEDULED' || eff === 'PREAUCTION'
      || eff === 'AWARDED' || eff === 'CANCELLED'
    ) {
      return eff;
    }
    // eff === 'DRAFT' — aukcja utworzona, ale bez harmonogramu: liczymy jako przygotowane.
    return listingStatus === 'ARCHIVED' ? 'ARCHIVED' : 'READY';
  }
  if (listingStatus === 'DRAFT') return 'DRAFT';
  if (listingStatus === 'ARCHIVED') return 'ARCHIVED';
  return 'READY'; // PUBLISHED bez aukcji
}

const listingInclude = {
  photos: { orderBy: [{ isMain: 'desc' as const }, { order: 'asc' as const }] },
  equipment: { include: { field: { include: { group: true } } } },
  damages: { orderBy: { order: 'asc' as const }, include: { photos: { orderBy: { order: 'asc' as const } } } },
  attachments: { orderBy: { order: 'asc' as const } },
  auction: true,
  createdBy: { select: { id: true, fullName: true, email: true } },
};

export const ListingsService = {
  async list(params: { status?: string; search?: string }) {
    const where: any = {};
    if (params.status) where.status = params.status;
    if (params.search) {
      where.OR = [
        { vin: { contains: params.search, mode: 'insensitive' } },
        { marka: { contains: params.search, mode: 'insensitive' } },
        { model: { contains: params.search, mode: 'insensitive' } },
        { numerRejestracyjny: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    return prisma.listing.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        photos: { where: { isMain: true }, take: 1 },
        auction: { select: { id: true, status: true, endAt: true } },
        _count: { select: { photos: true } },
      },
    });
  },

  async get(id: string) {
    const listing = await prisma.listing.findUnique({ where: { id }, include: listingInclude });
    if (!listing) throw new NotFoundError('Nie znaleziono ogłoszenia.');
    return listing;
  },

  /**
   * Lejek importera: jedna lista łącząca ogłoszenia i aukcje w jeden proces.
   * Jeden wiersz = jedno ogłoszenie z etapem (od szkicu do rozstrzygnięcia).
   * Sortowanie: etap rosnąco (nierozstrzygnięte/trwające na górze, przygotowane
   * niżej, zamknięte na dole); w obrębie etapu wg czasu (najbliższy koniec/start
   * na górze, a dla przygotowanych/zamkniętych — najnowsze na górze).
   */
  async pipeline(params: { search?: string } = {}) {
    const where: any = {};
    if (params.search) {
      where.OR = [
        { vin: { contains: params.search, mode: 'insensitive' } },
        { marka: { contains: params.search, mode: 'insensitive' } },
        { model: { contains: params.search, mode: 'insensitive' } },
        { numerRejestracyjny: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    const listings = await prisma.listing.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        photos: { where: { isMain: true }, take: 1, select: { url: true } },
        auction: { include: { awardedBid: { select: { amount: true } } } },
      },
    });

    // Agregacja ofert dla wszystkich aukcji jednym zapytaniem (bez N+1).
    const agg = await prisma.bid.groupBy({
      by: ['auctionId'],
      _max: { amount: true },
      _count: { _all: true },
    });
    const byAuction = new Map<string, { max: number | null; count: number }>();
    for (const g of agg) byAuction.set(g.auctionId, { max: num(g._max.amount), count: g._count._all });

    const now = new Date();
    const rows = listings.map((l) => {
      const a = (l as any).auction as (typeof listings)[number]['auction'];
      const eff = a ? effectiveStatus(a, now) : null;
      const stage = deriveStage(l.status, eff);
      const bidInfo = a ? byAuction.get(a.id) : undefined;
      return {
        listingId: l.id,
        stage,
        stageRank: STAGE_RANK[stage] ?? 99,
        updatedAt: l.updatedAt,
        listing: {
          id: l.id,
          marka: l.marka,
          model: l.model,
          wersja: l.wersja,
          rokProdukcji: l.rokProdukcji,
          przebieg: l.przebieg,
          rodzajPaliwa: l.rodzajPaliwa,
          vin: l.vin,
          status: l.status,
          cenaBrutto: num(l.cenaBrutto),
          mainPhoto: (l as any).photos?.[0]?.url ?? null,
        },
        auction: a
          ? {
              id: a.id,
              status: eff,
              storedStatus: a.status,
              startAt: a.startAt,
              endAt: a.endAt,
              plannedAt: a.plannedAt,
              targetAll: a.targetAll,
              cenaWywolawcza: num(a.cenaWywolawcza),
              minPostapienie: num(a.minPostapienie),
              antiSnipingMinutes: a.antiSnipingMinutes,
              bidsCount: bidInfo?.count ?? 0,
              currentHighest: bidInfo?.max ?? null,
              awardedAmount: num((a as any).awardedBid?.amount),
            }
          : null,
      };
    });

    // Klucz czasowy do sortowania wtórnego (w obrębie tego samego etapu).
    const MAX = Number.MAX_SAFE_INTEGER;
    const timeKey = (r: (typeof rows)[number]): number => {
      if (r.auction && r.stage === 'SCHEDULED') {
        return r.auction.startAt ? new Date(r.auction.startAt).getTime() : MAX; // najbliższy start na górze
      }
      if (r.auction && r.stage === 'PREAUCTION') {
        return r.auction.plannedAt ? new Date(r.auction.plannedAt).getTime() : MAX; // najbliższy planowany termin
      }
      if (r.auction && (r.stage === 'ACTIVE' || r.stage === 'ENDED')) {
        return r.auction.endAt ? new Date(r.auction.endAt).getTime() : MAX; // najbliższy koniec na górze
      }
      return -new Date(r.updatedAt).getTime(); // przygotowane/zamknięte — najnowsze na górze
    };
    rows.sort((x, y) => x.stageRank - y.stageRank || timeKey(x) - timeKey(y));
    return rows;
  },

  async create(input: CreateListingInput, userId: string) {
    // Schemat nie ma unikalnego indeksu na VIN (istniejące dane mogą zawierać
    // duplikaty), więc pilnujemy tego tutaj: dwa ogłoszenia tego samego auta
    // oznaczałyby dwie równoległe aukcje na jeden pojazd.
    const duplikat = await prisma.listing.findFirst({ where: { vin: input.vin }, select: { id: true } });
    if (duplikat) throw new ConflictError('Ogłoszenie z tym numerem VIN już istnieje.');

    const { equipment, vehicle } = splitInput(input);
    const listing = await prisma.listing.create({
      data: {
        ...vehicle,
        czyPowypadkowy: vehicle.czyPowypadkowy ?? false,
        createdById: userId,
        equipment: equipment && equipment.length
          ? { create: equipment.map((e) => ({ fieldId: e.fieldId, value: e.value })) }
          : undefined,
      },
      include: listingInclude,
    });
    return listing;
  },

  async update(id: string, input: UpdateListingInput, actor?: Actor) {
    const existing = await prisma.listing.findUnique({ where: { id }, include: { auction: true } });
    if (!existing) throw new NotFoundError('Nie znaleziono ogłoszenia.');
    const { equipment, vehicle } = splitInput(input);

    const eff = existing.auction ? effectiveStatus(existing.auction) : null;
    const changed = changedFields(existing, vehicle);

    // Podczas TRWAJĄCEJ aukcji blokujemy zmianę kluczowych pól (identyfikacja + cena).
    if (eff === 'ACTIVE') {
      const lockedChanged = changed.filter((k) => LOCKED_DURING_ACTIVE.has(k));
      if (lockedChanged.length) {
        throw new BadRequestError(
          `Podczas trwającej aukcji nie można zmienić: ${lockedChanged.map(fieldLabel).join(', ')}. ` +
          'Zakończ lub anuluj aukcję, aby edytować te pola.',
        );
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.listing.update({ where: { id }, data: vehicle });
      if (equipment) {
        await tx.listingEquipment.deleteMany({ where: { listingId: id } });
        if (equipment.length) {
          await tx.listingEquipment.createMany({
            data: equipment.map((e) => ({ listingId: id, fieldId: e.fieldId, value: e.value })),
          });
        }
      }
      return tx.listing.findUnique({ where: { id }, include: listingInclude });
    });

    // Zapis zmiany do historii aukcji (widocznej dla wszystkich)
    if (changed.length) {
      await logAuctionChangeForListing(id, actor ?? null, `Zmieniono w ogłoszeniu: ${changed.map(fieldLabel).join(', ')}`);
    }

    return result;
  },

  async setEquipment(id: string, equipment: EquipmentValue[], actor?: Actor) {
    const existing = await prisma.listing.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Nie znaleziono ogłoszenia.');
    await prisma.$transaction([
      prisma.listingEquipment.deleteMany({ where: { listingId: id } }),
      prisma.listingEquipment.createMany({
        data: equipment.map((e) => ({ listingId: id, fieldId: e.fieldId, value: e.value })),
      }),
    ]);
    await logAuctionChangeForListing(id, actor ?? null, 'Zaktualizowano wyposażenie');
    return this.get(id);
  },

  async setStatus(id: string, status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED') {
    const existing = await prisma.listing.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Nie znaleziono ogłoszenia.');
    return prisma.listing.update({ where: { id }, data: { status }, include: listingInclude });
  },

  /**
   * Usuwa ogłoszenie wraz z aukcją, zdjęciami, szkodami i załącznikami.
   *
   * `force` (tylko ADMIN) pozwala skasować też ogłoszenie z aukcją, na którą
   * złożono oferty — inaczej takiego pojazdu nie da się zdjąć z portalu bez
   * dostępu do bazy.
   */
  async remove(id: string, opts: { force?: boolean } = {}) {
    const existing = await prisma.listing.findUnique({ where: { id }, include: { auction: { include: { bids: true } } } });
    if (!existing) throw new NotFoundError('Nie znaleziono ogłoszenia.');
    if (existing.auction && existing.auction.bids.length > 0 && !opts.force) {
      throw new BadRequestError('Nie można usunąć ogłoszenia z aukcją, która ma złożone oferty. Zarchiwizuj je zamiast usuwać.');
    }
    // Rekordy znikają kaskadowo, ale pliki na dysku zostawały sierotami — nadal
    // do pobrania po znanym URL-u. Kasujemy katalogi galerii, dokumentów szkodowych
    // i załączników tego ogłoszenia.
    const szkody = await prisma.listingDamage.findMany({ where: { listingId: id }, select: { id: true } });

    if (existing.auction) {
      // Auction.awardedBidId wskazuje na Bid, a Bid kaskaduje z Auction — cykl,
      // na którym Postgres potrafi się wyłożyć. Zwalniamy referencję wcześniej.
      await prisma.auction.update({
        where: { id: existing.auction.id },
        data: { awardedBidId: null, awardedById: null, awardedAt: null },
      });
      // Powiadomienia trzymają tylko luźne auctionId (bez klucza obcego), więc
      // po kaskadzie zostałyby jako linki donikąd.
      await prisma.notification.deleteMany({ where: { auctionId: existing.auction.id } });
    }

    await prisma.listing.delete({ where: { id } });

    for (const katalog of [listingUploadDir(id), attachmentDir(id)]) {
      try { fs.rmSync(katalog, { recursive: true, force: true }); } catch { /* pliki są wtórne wobec bazy */ }
    }
    for (const d of szkody) {
      try { fs.rmSync(damageUploadDir(d.id), { recursive: true, force: true }); } catch { /* jw. */ }
    }
    return { ok: true };
  },

  /** Liczby rekordów, które zniknęłyby przy czyszczeniu portalu z pojazdów. */
  async purgeStats() {
    return {
      ogloszenia: await prisma.listing.count(),
      aukcje: await prisma.auction.count(),
      oferty: await prisma.bid.count(),
      zdjecia: await prisma.photo.count(),
      szkody: await prisma.listingDamage.count(),
      zalaczniki: await prisma.listingAttachment.count(),
    };
  },

  /**
   * Kasuje WSZYSTKIE pojazdy z portalu: ogłoszenia, aukcje, oferty, zdarzenia,
   * zdjęcia, szkody i załączniki wraz z plikami na dysku. Konta, słowniki,
   * marki/modele, definicje wyposażenia i branding zostają nietknięte.
   *
   * Operacja nieodwracalna — dostępna tylko dla ADMIN-a i tylko z jawnym
   * potwierdzeniem w treści żądania.
   */
  async purgeAll() {
    // Kolejność jak przy pojedynczym usuwaniu: najpierw zwalniamy awardedBidId.
    await prisma.auction.updateMany({ data: { awardedBidId: null, awardedById: null, awardedAt: null } });

    const aukcje = await prisma.auction.findMany({ select: { id: true } });
    const idAukcji = aukcje.map((a) => a.id);

    const usunieto = {
      oferty: (await prisma.bid.deleteMany({})).count,
      zdarzenia: (await prisma.auctionEvent.deleteMany({})).count,
      powiadomienia: idAukcji.length
        ? (await prisma.notification.deleteMany({ where: { auctionId: { in: idAukcji } } })).count
        : 0,
      aukcje: (await prisma.auction.deleteMany({})).count,
      zdjeciaSzkod: (await prisma.damagePhoto.deleteMany({})).count,
      szkody: (await prisma.listingDamage.deleteMany({})).count,
      zdjecia: (await prisma.photo.deleteMany({})).count,
      zalaczniki: (await prisma.listingAttachment.deleteMany({})).count,
      wyposazenie: (await prisma.listingEquipment.deleteMany({})).count,
      ogloszenia: (await prisma.listing.deleteMany({})).count,
    };

    // Katalog brandingu (logo, favicon) zostaje — nie należy do pojazdów.
    for (const katalog of ['listings', 'damages', 'attachments']) {
      const sciezka = path.join(UPLOADS_DIR, katalog);
      try { fs.rmSync(sciezka, { recursive: true, force: true }); } catch { /* pliki są wtórne wobec bazy */ }
    }

    return usunieto;
  },
};
