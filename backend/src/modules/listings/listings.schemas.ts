import { z } from 'zod';
import {
  vinSchema, optionalPlainText, plainText, moneySchema,
  yearSchema, mileageSchema, engineCapacitySchema, powerSchema,
  seatsSchema, doorsSchema, batteryStateSchema, vatRateSchema,
} from '../../core/utils/validators.js';

export const gearboxEnum = z.enum(['MANUALNA', 'AUTOMATYCZNA', 'POLAUTOMATYCZNA', 'BEZSTOPNIOWA_CVT']);
export const driveEnum = z.enum(['PRZEDNI', 'TYLNY', 'NA_CZTERY_KOLA']);
export const wheelsSeasonEnum = z.enum(['LATO', 'ZIMA', 'WIELOSEZONOWE']);
export const listingStatusEnum = z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']);

const optDate = z.coerce.date().nullish();

/** Numer rejestracyjny — litery, cyfry i spacje, długość jak w polskich tablicach. */
const plateSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((v) => v === '' || /^[A-Z0-9 ]{4,10}$/.test(v), 'Nieprawidłowy numer rejestracyjny')
  .nullish()
  .transform((v) => (v === '' ? null : v));

// Wartości wyposażenia przypisane do ogłoszenia
export const equipmentValueSchema = z.object({
  fieldId: z.string().min(1),
  value: z.string().max(4000), // BOOLEAN: "true"/"false"; ENUM: opcja; MULTI: JSON tablicy; TEXT: tekst
});

export const createListingSchema = z.object({
  status: listingStatusEnum.optional(),

  // Identyfikacja
  vin: vinSchema,
  numerRejestracyjny: plateSchema,
  rokProdukcji: yearSchema.nullish(),
  marka: plainText(1, 60, 'Marka'),
  model: plainText(1, 60, 'Model'),
  wersja: optionalPlainText(120, 'Wersja'),
  nadwozie: optionalPlainText(60, 'Nadwozie'),
  segment: optionalPlainText(60, 'Segment'),

  // Rejestracja / przebieg
  dataRejestracji: optDate,
  data1stRejestracji: optDate,
  przebieg: mileageSchema.nullish(),

  // Napęd / silnik
  silnikPojemnosc: engineCapacitySchema.nullish(),
  silnikNazwa: optionalPlainText(120, 'Nazwa silnika'),
  moc: powerSchema.nullish(),
  rodzajPaliwa: optionalPlainText(40, 'Rodzaj paliwa'), // wartość ze słownika FUEL
  skrzyniaRodzaj: gearboxEnum.nullish(),
  skrzyniaNazwa: optionalPlainText(120, 'Nazwa skrzyni'),
  naped: driveEnum.nullish(),

  // Wygląd
  kolorZewnetrzny: optionalPlainText(60, 'Kolor'),
  kolorNazwa: optionalPlainText(120, 'Nazwa koloru'),
  tapicerkaRodzaj: optionalPlainText(60, 'Rodzaj tapicerki'),
  tapicerkaNazwa: optionalPlainText(120, 'Nazwa tapicerki'),
  kola: optionalPlainText(120, 'Koła'),
  kolaSezon: wheelsSeasonEnum.nullish(),
  liczbaMiejsc: seatsSchema.nullish(),
  liczbaDrzwi: doorsSchema.nullish(),

  // Elektryk / bateria
  stanBaterii: batteryStateSchema.nullish(),
  pojemnoscBaterii: moneySchema.nullish(),
  rodzajBaterii: optionalPlainText(60, 'Rodzaj baterii'),

  // Zakup / VAT / cena
  rodzajZakupu: optionalPlainText(60, 'Rodzaj zakupu'),
  cenaNetto: moneySchema.nullish(),
  cenaBrutto: moneySchema.nullish(),
  vat: moneySchema.nullish(),
  vatStawka: vatRateSchema.nullish(),
  czyPowypadkowy: z.boolean().optional(),

  opis: optionalPlainText(10_000, 'Opis'),

  // Wyposażenie (opcjonalnie wraz z tworzeniem)
  equipment: z.array(equipmentValueSchema).max(500).optional(),
});

export const updateListingSchema = createListingSchema.partial().extend({
  vin: vinSchema.optional(),
  marka: plainText(1, 60, 'Marka').optional(),
  model: plainText(1, 60, 'Model').optional(),
});

export const setEquipmentSchema = z.object({
  equipment: z.array(equipmentValueSchema).max(500),
});

export type CreateListingInput = z.infer<typeof createListingSchema>;
export type UpdateListingInput = z.infer<typeof updateListingSchema>;
