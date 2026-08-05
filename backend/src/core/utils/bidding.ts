/**
 * Opis: Reguła postąpienia w aukcji — jedno miejsce, w którym liczony jest próg
 * kolejnej oferty i sprawdzana poprawność kwoty.
 *
 * Kwoty w aukcji poruszają się po siatce zaczepionej na cenie wywoławczej i
 * rozstawionej co postąpienie. Oferta musi trafiać dokładnie w punkt tej siatki —
 * to reguła z Regulaminu, więc egzekwuje ją serwer, a nie interfejs.
 *
 * Siatka pełni też funkcję naprawczą: jeśli w bazie jest już oferta z groszami
 * (sprzed wprowadzenia walidacji), kolejny dopuszczalny próg wraca na równe kwoty.
 */

/** Domyślne postąpienie, gdy aukcja go nie określa. */
export const DEFAULT_STEP = 500;

/**
 * Najbliższy punkt siatki nie mniejszy niż `floor`.
 * Siatka: anchor, anchor + step, anchor + 2·step, …
 */
export function snapUpToGrid(anchor: number, step: number, floor: number): number {
  if (step <= 0) return Math.ceil(floor);
  const steps = Math.ceil((floor - anchor) / step);
  return anchor + Math.max(steps, 0) * step;
}

/**
 * Minimalna dopuszczalna kwota kolejnej oferty.
 *
 * @param anchor   cena wywoławcza (punkt zaczepienia siatki); brak = 0
 * @param step     postąpienie
 * @param topBid   aktualnie najwyższa oferta lub null, gdy ofert jeszcze nie ma
 */
export function minNextBid(anchor: number | null, step: number, topBid: number | null): number {
  const base = anchor ?? 0;
  const floor = topBid === null ? base : topBid + step;
  return snapUpToGrid(base, step, floor);
}

export interface BidRuleViolation {
  /** Gotowy komunikat dla użytkownika. */
  message: string;
}

/**
 * Sprawdza kwotę oferty względem pełnej reguły: liczba całkowita, nie niższa niż
 * próg i trafiająca w siatkę postąpień. Zwraca null, gdy kwota jest poprawna.
 */
export function validateBidAmount(
  amount: number,
  anchor: number | null,
  step: number,
  topBid: number | null,
): BidRuleViolation | null {
  if (!Number.isFinite(amount)) {
    return { message: 'Kwota oferty musi być liczbą.' };
  }
  if (!Number.isInteger(amount)) {
    return { message: 'Oferta musi być podana w pełnych złotych — bez groszy.' };
  }

  const required = minNextBid(anchor, step, topBid);
  if (amount < required) {
    return {
      message: topBid === null
        ? `Pierwsza oferta musi wynosić co najmniej ${required.toLocaleString('pl-PL')} zł.`
        : `Oferta musi wynosić co najmniej ${required.toLocaleString('pl-PL')} zł (aktualna najwyższa + postąpienie).`,
    };
  }

  const base = anchor ?? 0;
  if (step > 0 && (amount - base) % step !== 0) {
    const lower = snapUpToGrid(base, step, amount) - step;
    const upper = snapUpToGrid(base, step, amount);
    const hint = lower >= required ? lower : upper;
    return {
      message: `Oferta musi być wielokrotnością postąpienia ${step.toLocaleString('pl-PL')} zł. `
        + `Najbliższa poprawna kwota to ${hint.toLocaleString('pl-PL')} zł.`,
    };
  }

  return null;
}
