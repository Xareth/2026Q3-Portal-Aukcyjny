/**
 * Opis: Kierowanie aukcji do grup mailingowych. Grupą jest marka ze słownika
 * (CarMake) przypisana dealerowi — patrz model DealerMake.
 *
 * Jedna reguła obowiązuje wszędzie: aukcja `targetAll` jest dla każdego dealera,
 * aukcja skierowana do grup — tylko dla dealerów mających którąś z jej marek.
 * Ta sama reguła decyduje o widoczności (lista, szczegóły, licytacja) i o tym,
 * kto dostaje e-mail. Trzymamy ją w jednym miejscu, bo rozjechanie się widoczności
 * z wysyłką oznaczałoby albo maile o aukcjach nie do otwarcia, albo aukcje
 * widoczne dla kogoś, kogo o nich nie powiadomiliśmy.
 */
import { prisma } from '../../core/database/client.js';

/** Marki (grupy) przypisane dealerowi. */
export async function dealerMakeIds(dealerId: string): Promise<string[]> {
  const rows = await prisma.dealerMake.findMany({ where: { dealerId }, select: { makeId: true } });
  return rows.map((r) => r.makeId);
}

/**
 * Fragment `where` Prismy zawężający aukcje do widocznych dla dealera.
 * Dealer bez przypisanych marek widzi wyłącznie aukcje otwarte (`targetAll`).
 */
export async function visibilityFilter(dealerId: string) {
  const makeIds = await dealerMakeIds(dealerId);
  if (!makeIds.length) return { targetAll: true };
  return {
    OR: [
      { targetAll: true },
      { targetMakes: { some: { makeId: { in: makeIds } } } },
    ],
  };
}

/** Czy dealer ma prawo widzieć tę konkretną aukcję. */
export async function canDealerSee(auctionId: string, dealerId: string): Promise<boolean> {
  const auction = await prisma.auction.findUnique({
    where: { id: auctionId },
    select: { targetAll: true, targetMakes: { select: { makeId: true } } },
  });
  if (!auction) return false;
  if (auction.targetAll) return true;
  const makeIds = await dealerMakeIds(dealerId);
  if (!makeIds.length) return false;
  return auction.targetMakes.some((t) => makeIds.includes(t.makeId));
}

export interface DealerOdbiorca {
  id: string;
  email: string;
  fullName: string;
  companyName: string | null;
}

/**
 * Aktywni dealerzy, do których kierowana jest aukcja — odbiorcy e-maili
 * i powiadomień w aplikacji.
 *
 * Aukcja skierowana do grup, na które nikt jeszcze nie jest zapisany, daje pustą
 * listę. To poprawny wynik, nie błąd: nie ma komu wysłać, bo nikt nie handluje
 * tą marką. Wywołujący raportuje liczbę odbiorców, żeby importer to zobaczył.
 */
export async function targetDealers(auctionId: string): Promise<DealerOdbiorca[]> {
  const auction = await prisma.auction.findUnique({
    where: { id: auctionId },
    select: { targetAll: true, targetMakes: { select: { makeId: true } } },
  });
  if (!auction) return [];

  const where: any = { role: 'DEALER', isActive: true };
  if (!auction.targetAll) {
    const makeIds = auction.targetMakes.map((t) => t.makeId);
    if (!makeIds.length) return [];
    where.makes = { some: { makeId: { in: makeIds } } };
  }

  return prisma.user.findMany({
    where,
    select: { id: true, email: true, fullName: true, companyName: true },
  });
}

/**
 * Zamienia listę id marek na dane do zapisu w AuctionTargetMake, odsiewając
 * identyfikatory nieistniejące w słowniku. Bez tego literówka w żądaniu kończyła
 * się błędem klucza obcego (500) zamiast czytelnej odmowy.
 */
export async function walidujMarki(makeIds: string[]): Promise<string[]> {
  const unikalne = [...new Set(makeIds.filter(Boolean))];
  if (!unikalne.length) return [];
  const istniejace = await prisma.carMake.findMany({
    where: { id: { in: unikalne } },
    select: { id: true },
  });
  return istniejace.map((m) => m.id);
}
