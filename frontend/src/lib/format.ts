/**
 * Opis: Funkcje pomocnicze — formatowanie kwot, dat, etykiety enumów, kolory tagów.
 */
import type { AuctionStatus, BidOutcome } from '@/types';

/**
 * Kwota w złotych. Grosze pokazywane tylko wtedy, gdy faktycznie występują —
 * dzięki temu nigdy nie wyświetlamy zaokrąglonej kwoty jako rzeczywistej.
 * Po wprowadzeniu walidacji oferty kwoty aukcyjne są całkowite, ale w danych
 * historycznych grosze mogą się jeszcze pojawić.
 */
export function formatPLN(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  const hasGrosze = Math.abs(value - Math.round(value)) > 0.004;
  return new Intl.NumberFormat('pl-PL', {
    style: 'currency',
    currency: 'PLN',
    minimumFractionDigits: hasGrosze ? 2 : 0,
    maximumFractionDigits: hasGrosze ? 2 : 0,
  }).format(value);
}

/**
 * Kwota do wpisania w pole formularza — ten sam separator dziesiętny co w prezentacji,
 * bez symbolu waluty. Używane m.in. jako podpowiedź w polu oferty.
 */
export function formatAmountPlain(value: number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const hasGrosze = !Number.isInteger(value);
  return new Intl.NumberFormat('pl-PL', {
    minimumFractionDigits: hasGrosze ? 2 : 0,
    maximumFractionDigits: hasGrosze ? 2 : 0,
  }).format(value);
}

/**
 * Polska odmiana rzeczownika przez liczbę: 1 dzień, 2 dni, 5 dni.
 * @param forms [liczba pojedyncza, liczba mnoga 2–4, liczba mnoga 5+]
 */
export function plural(n: number, forms: [string, string, string]): string {
  const abs = Math.abs(n);
  if (abs === 1) return forms[0];
  const last = abs % 10;
  const lastTwo = abs % 100;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return forms[1];
  return forms[2];
}

export function formatNumber(value: number | null | undefined, suffix = ''): string {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('pl-PL').format(value) + (suffix ? ` ${suffix}` : '');
}

export function formatDate(d: string | Date | null | undefined): string {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('pl-PL');
}

export function formatDateTime(d: string | Date | null | undefined): string {
  if (!d) return '—';
  return new Date(d).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' });
}

/** Ile zostało czasu do daty (np. "2 dni 4 godz."). */
export function timeLeft(endAt: string | Date | null | undefined): string {
  if (!endAt) return '—';
  const ms = new Date(endAt).getTime() - Date.now();
  if (ms <= 0) return 'zakończona';
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (d > 0) return `${d} ${plural(d, ['dzień', 'dni', 'dni'])} ${h} godz.`;
  if (h > 0) return `${h} godz. ${m} min`;
  return `${m} min`;
}

// ── Etykiety enumów pojazdu
export const FUEL_LABELS: Record<string, string> = {
  BENZYNA: 'Benzyna', DIESEL: 'Diesel', HYBRYDA: 'Hybryda', HYBRYDA_PLUG_IN: 'Hybryda plug-in',
  ELEKTRYCZNY: 'Elektryczny', LPG: 'LPG', CNG: 'CNG', WODOR: 'Wodór', INNE: 'Inne',
};
export const GEARBOX_LABELS: Record<string, string> = {
  MANUALNA: 'Manualna', AUTOMATYCZNA: 'Automatyczna', POLAUTOMATYCZNA: 'Półautomatyczna', BEZSTOPNIOWA_CVT: 'CVT',
};
export const DRIVE_LABELS: Record<string, string> = {
  PRZEDNI: 'Przedni', TYLNY: 'Tylny', NA_CZTERY_KOLA: '4×4',
};
export const WHEELS_SEASON_LABELS: Record<string, string> = {
  LATO: 'Letnie', ZIMA: 'Zimowe', WIELOSEZONOWE: 'Wielosezonowe',
};

export const FUEL_OPTIONS = Object.entries(FUEL_LABELS).map(([value, label]) => ({ value, label }));
export const GEARBOX_OPTIONS = Object.entries(GEARBOX_LABELS).map(([value, label]) => ({ value, label }));
export const DRIVE_OPTIONS = Object.entries(DRIVE_LABELS).map(([value, label]) => ({ value, label }));
export const WHEELS_SEASON_OPTIONS = Object.entries(WHEELS_SEASON_LABELS).map(([value, label]) => ({ value, label }));

export function label(map: Record<string, string>, key: string | null | undefined): string {
  if (!key) return '—';
  return map[key] || key;
}

// ── Statusy aukcji
export const AUCTION_STATUS: Record<AuctionStatus, { label: string; color: string }> = {
  DRAFT: { label: 'Szkic', color: 'default' },
  PREAUCTION: { label: 'Zapowiedź', color: 'purple' },
  SCHEDULED: { label: 'Zaplanowana', color: 'blue' },
  ACTIVE: { label: 'Trwa', color: 'green' },
  ENDED: { label: 'Zakończona (do decyzji)', color: 'orange' },
  AWARDED: { label: 'Rozstrzygnięta', color: 'gold' },
  CANCELLED: { label: 'Anulowana', color: 'red' },
};

export const LISTING_STATUS: Record<string, { label: string; color: string }> = {
  DRAFT: { label: 'Szkic', color: 'default' },
  PUBLISHED: { label: 'Opublikowane', color: 'green' },
  ARCHIVED: { label: 'Zarchiwizowane', color: 'red' },
};

export const BID_OUTCOME: Record<BidOutcome, { label: string; color: string }> = {
  LEADING: { label: 'Prowadzisz', color: 'green' },
  OUTBID: { label: 'Przebity', color: 'orange' },
  WON: { label: 'Wygrana', color: 'gold' },
  LOST: { label: 'Przegrana', color: 'red' },
  PENDING: { label: 'Oczekuje na decyzję', color: 'blue' },
};
