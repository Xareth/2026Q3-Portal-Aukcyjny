/**
 * Opis: Wspólne walidatory pól wprowadzanych przez użytkownika.
 *
 * Zasada: serwer sprawdza nie tylko obecność i typ pola, ale też jego sens —
 * format, zakres i brak aktywnej treści. Reguły biznesowe (np. postąpienie
 * w aukcji) muszą być egzekwowane tutaj, a nie wyłącznie w interfejsie.
 */
import { z } from 'zod';

// ── Tekst ────────────────────────────────────────────────────────────────────

/** Znaki, które w polach tekstowych oznaczają próbę wstrzyknięcia znaczników. */
const MARKUP = /[<>]/;

/**
 * Pole tekstowe bez znaczników HTML. React escapuje wartości przy renderowaniu,
 * ale dane trafiają też do e-maili, eksportów i historii — czyścimy je u źródła.
 */
export function plainText(min: number, max: number, label: string) {
  return z
    .string()
    .trim()
    .min(min, `${label}: minimum ${min} zn.`)
    .max(max, `${label}: maksimum ${max} zn.`)
    .refine((v) => !MARKUP.test(v), `${label}: niedozwolone znaki < >`);
}

/** Opcjonalne pole tekstowe bez znaczników (puste = null). */
export function optionalPlainText(max: number, label: string) {
  return z
    .string()
    .trim()
    .max(max, `${label}: maksimum ${max} zn.`)
    .refine((v) => !MARKUP.test(v), `${label}: niedozwolone znaki < >`)
    .nullish()
    .transform((v) => (v === '' ? null : v));
}

/** Oczyszcza nazwę pliku do bezpiecznego wyświetlenia (bez ścieżek i znaków sterujących). */
export function sanitizeFileName(name?: string | null): string {
  if (!name) return '';
  const base = name.split(/[\\/]/).pop() ?? '';
  return base
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>"]/g, '')
    .trim()
    .slice(0, 180);
}

// ── VIN ──────────────────────────────────────────────────────────────────────

/** VIN: dokładnie 17 znaków, bez liter I, O i Q (norma ISO 3779). */
const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;

export const vinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((v) => VIN_PATTERN.test(v), 'VIN musi mieć 17 znaków (bez liter I, O, Q)');

// ── NIP ──────────────────────────────────────────────────────────────────────

const NIP_WEIGHTS = [6, 5, 7, 2, 3, 4, 5, 6, 7];

/** Weryfikuje polski NIP: 10 cyfr + suma kontrolna. */
export function isValidNip(value: string): boolean {
  const digits = value.replace(/[\s-]/g, '');
  if (!/^\d{10}$/.test(digits)) return false;
  const sum = NIP_WEIGHTS.reduce((acc, weight, i) => acc + weight * Number(digits[i]), 0);
  const checksum = sum % 11;
  if (checksum === 10) return false;
  return checksum === Number(digits[9]);
}

/**
 * Numer identyfikacji podatkowej — polski NIP albo unijny numer VAT.
 *
 * Portal jest B2B i obsługuje kontrahentów spoza Polski, więc wymuszanie samego
 * polskiego formatu blokowałoby zagraniczne firmy oraz edycję kont wprowadzonych
 * przed tą walidacją. Zasada: 10 cyfr traktujemy jako polski NIP i sprawdzamy sumę
 * kontrolną; wartość z prefiksem kraju przyjmujemy po sprawdzeniu kształtu
 * (prefiks „PL" sprowadzamy do polskiej reguły).
 */
const VAT_UE = /^[A-Z]{2}[A-Z0-9]{6,14}$/;

export function isValidTaxId(value: string): boolean {
  const v = value.replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{10}$/.test(v)) return isValidNip(v);
  if (/^PL\d{10}$/.test(v)) return isValidNip(v.slice(2));
  return VAT_UE.test(v);
}

const normalizujNip = (v: string) => v.replace(/[\s-]/g, '').toUpperCase();

const KOMUNIKAT_NIP = 'Nieprawidłowy NIP — podaj 10 cyfr (PL) lub numer VAT UE z prefiksem kraju';

/** NIP wymagany. */
export const nipSchema = z
  .string()
  .trim()
  .transform(normalizujNip)
  .refine(isValidTaxId, KOMUNIKAT_NIP);

/** NIP opcjonalny — puste pole dozwolone, wypełnione musi być poprawne. */
export const optionalNipSchema = z
  .string()
  .trim()
  .transform(normalizujNip)
  .refine((v) => v === '' || isValidTaxId(v), KOMUNIKAT_NIP)
  .nullish()
  .transform((v) => (v === '' ? null : v));

// ── Telefon ──────────────────────────────────────────────────────────────────

export const optionalPhoneSchema = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\+?[\d\s()-]{9,20}$/.test(v), 'Nieprawidłowy numer telefonu')
  .nullish()
  .transform((v) => (v === '' ? null : v));

// ── Hasło ────────────────────────────────────────────────────────────────────

/** Najczęściej spotykane hasła — odrzucane niezależnie od spełnienia reguł długości. */
const COMMON_PASSWORDS = new Set([
  '12345678', '123456789', '1234567890', 'password', 'password1', 'passw0rd',
  'qwerty123', 'qwertyui', 'zaq12wsx', 'zaq1@wsx', 'admin123', 'iloveyou',
  'haslo123', 'haslo1234', 'polska123', 'samochod', 'portal123', 'aukcje123',
  '11111111', '00000000', 'abcd1234', 'qwerty12', 'lettmein', 'letmein1',
]);

/**
 * Polityka hasła: min. 10 znaków, litera i cyfra, bez haseł ze słownika.
 * Egzekwowana po stronie serwera — interfejs tylko ją odzwierciedla.
 */
export const passwordSchema = z
  .string()
  .min(10, 'Hasło musi mieć min. 10 znaków')
  .max(128, 'Hasło jest zbyt długie (maks. 128 zn.)')
  .refine((v) => /\p{L}/u.test(v), 'Hasło musi zawierać co najmniej jedną literę')
  .refine((v) => /\d/.test(v), 'Hasło musi zawierać co najmniej jedną cyfrę')
  .refine((v) => !COMMON_PASSWORDS.has(v.toLowerCase()), 'To hasło jest zbyt popularne — wybierz inne')
  .refine((v) => !/^(.)\1+$/.test(v), 'Hasło nie może składać się z jednego powtarzanego znaku');

// ── Zakresy liczbowe pojazdu ─────────────────────────────────────────────────

/** Najstarszy dopuszczalny rocznik — pojazdy zabytkowe też muszą się mieścić. */
export const MIN_YEAR = 1900;
/** Rok przyszły dopuszczamy (przedsprzedaż), dalej już nie. */
export const maxYear = () => new Date().getFullYear() + 1;

export const yearSchema = z.coerce
  .number()
  .int('Rok produkcji musi być liczbą całkowitą')
  .min(MIN_YEAR, `Rok produkcji nie może być wcześniejszy niż ${MIN_YEAR}`)
  .refine((v) => v <= maxYear(), `Rok produkcji nie może być późniejszy niż ${maxYear()}`);

export const mileageSchema = z.coerce
  .number()
  .int('Przebieg musi być liczbą całkowitą')
  .min(0, 'Przebieg nie może być ujemny')
  .max(2_000_000, 'Przebieg przekracza dopuszczalny zakres (2 000 000 km)');

export const engineCapacitySchema = z.coerce
  .number()
  .int('Pojemność silnika musi być liczbą całkowitą')
  .min(0, 'Pojemność silnika nie może być ujemna')
  .max(20_000, 'Pojemność silnika przekracza dopuszczalny zakres (20 000 cm³)');

export const powerSchema = z.coerce
  .number()
  .int('Moc musi być liczbą całkowitą')
  .min(0, 'Moc nie może być ujemna')
  .max(2_000, 'Moc przekracza dopuszczalny zakres (2000 KM)');

export const seatsSchema = z.coerce
  .number()
  .int('Liczba miejsc musi być liczbą całkowitą')
  .min(1, 'Liczba miejsc musi być dodatnia')
  .max(100, 'Liczba miejsc przekracza dopuszczalny zakres');

export const doorsSchema = z.coerce
  .number()
  .int('Liczba drzwi musi być liczbą całkowitą')
  .min(1, 'Liczba drzwi musi być dodatnia')
  .max(10, 'Liczba drzwi przekracza dopuszczalny zakres');

export const batteryStateSchema = z.coerce
  .number()
  .int('Stan baterii musi być liczbą całkowitą')
  .min(0, 'Stan baterii nie może być ujemny')
  .max(100, 'Stan baterii podaje się w procentach (0–100)');

export const vatRateSchema = z.coerce
  .number()
  .int('Stawka VAT musi być liczbą całkowitą')
  .min(0, 'Stawka VAT nie może być ujemna')
  .max(100, 'Stawka VAT nie może przekraczać 100%');

// ── Kwoty ────────────────────────────────────────────────────────────────────

/** Górna granica sensowności dla kwot w portalu (cena pojazdu, oferta). */
export const MAX_AMOUNT = 100_000_000;

/** Kwota pieniężna: nieujemna, maks. 2 miejsca po przecinku, w granicach sensowności. */
export const moneySchema = z.coerce
  .number()
  .nonnegative('Kwota nie może być ujemna')
  .max(MAX_AMOUNT, `Kwota przekracza dopuszczalny zakres (${MAX_AMOUNT.toLocaleString('pl-PL')} zł)`)
  .refine((v) => Number.isFinite(v), 'Kwota musi być liczbą')
  // Porównanie z tolerancją — 10.12 * 100 daje w arytmetyce zmiennoprzecinkowej
  // 1011.9999999999999, więc test na równość odrzucałby poprawne kwoty.
  .refine(
    (v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6,
    'Kwota może mieć maksymalnie 2 miejsca po przecinku',
  );
