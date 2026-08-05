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
 * Z tego samego powodu parametry aukcji (cena wywoławcza, postąpienie) są tu
 * normalizowane — mogą pochodzić sprzed walidacji albo z ręcznej korekty w bazie.
 */
import { MAX_AMOUNT } from './validators.js';

/** Domyślne postąpienie, gdy aukcja go nie określa. */
export const DEFAULT_STEP = 500;

/**
 * Postąpienie sprowadzone do sensownej wartości.
 *
 * Parametry aukcji pochodzą z bazy i mogą być sprzed wprowadzenia walidacji
 * (albo z ręcznej korekty), więc nie ufamy im na słowo. Krok 0 lub ujemny
 * zniósłby obowiązek przebijania, a ułamkowy — rozjechałby siatkę z wymogiem
 * pełnych złotych i zakleszczył aukcję.
 */
export function normalizeStep(step: number | null | undefined): number {
  if (step === null || step === undefined) return DEFAULT_STEP;
  if (!Number.isFinite(step) || step < 1) return DEFAULT_STEP;
  return Math.max(1, Math.round(step));
}

/**
 * Punkt zaczepienia siatki sprowadzony do pełnych złotych.
 *
 * Cena wywoławcza z groszami (np. 87 000,55 zł z aukcji sprzed tej reguły)
 * dawałaby siatkę wyłącznie z kwot ułamkowych, których walidacja „pełne złote"
 * nigdy by nie przepuściła — aukcja stawałaby się nielicytowalna. Zaokrąglamy
 * w górę, żeby nie zejść poniżej ceny oczekiwanej przez importera.
 */
function normalizeAnchor(anchor: number | null | undefined): number {
  if (anchor === null || anchor === undefined || !Number.isFinite(anchor) || anchor <= 0) return 0;
  return Math.ceil(anchor);
}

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
 * @param anchor   cena wywoławcza (punkt zaczepienia siatki); brak = siatka od zera
 * @param step     postąpienie
 * @param topBid   aktualnie najwyższa oferta lub null, gdy ofert jeszcze nie ma
 */
export function minNextBid(anchor: number | null, step: number, topBid: number | null): number {
  const krok = normalizeStep(step);
  const base = normalizeAnchor(anchor);
  // Bez ceny wywoławczej pierwsza oferta i tak musi wynieść co najmniej jedno
  // postąpienie — inaczej próg wychodziłby zerowy i auto szłoby za grosze.
  const floor = topBid === null ? Math.max(base, krok) : topBid + krok;
  return snapUpToGrid(base, krok, floor);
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

  const krok = normalizeStep(step);
  const base = normalizeAnchor(anchor);
  const required = minNextBid(anchor, step, topBid);

  // Górna granica: jeśli kolejny próg wykracza poza dopuszczalny zakres kwot,
  // licytacja jest zamknięta. Bez tego komunikatu dealer dostawałby sprzeczne
  // odpowiedzi: „podaj co najmniej X" i zaraz „X przekracza dopuszczalny zakres".
  if (required > MAX_AMOUNT) {
    return { message: 'Licytacja osiągnęła górną granicę kwot obsługiwanych przez portal.' };
  }

  if (amount < required) {
    return {
      message: topBid === null
        ? `Pierwsza oferta musi wynosić co najmniej ${required.toLocaleString('pl-PL')} zł.`
        : `Oferta musi wynosić co najmniej ${required.toLocaleString('pl-PL')} zł (aktualna najwyższa + postąpienie).`,
    };
  }

  if ((amount - base) % krok !== 0) {
    // Podpowiadamy wyłącznie kwoty NIE NIŻSZE niż próg — inaczej sugerowalibyśmy
    // wartość, którą serwer za chwilę sam odrzuci.
    const gorna = snapUpToGrid(base, krok, amount);
    const dolna = gorna - krok;
    const hint = dolna >= required ? dolna : gorna;
    return {
      message: `Oferta musi być wielokrotnością postąpienia ${krok.toLocaleString('pl-PL')} zł. `
        + `Najbliższa poprawna kwota to ${hint.toLocaleString('pl-PL')} zł.`,
    };
  }

  return null;
}
