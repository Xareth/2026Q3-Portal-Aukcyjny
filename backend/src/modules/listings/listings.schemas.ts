import { z } from 'zod';

export const fuelEnum = z.enum([
  'BENZYNA', 'DIESEL', 'HYBRYDA', 'HYBRYDA_PLUG_IN', 'ELEKTRYCZNY', 'LPG', 'CNG', 'WODOR', 'INNE',
]);
export const gearboxEnum = z.enum(['MANUALNA', 'AUTOMATYCZNA', 'POLAUTOMATYCZNA', 'BEZSTOPNIOWA_CVT']);
export const driveEnum = z.enum(['PRZEDNI', 'TYLNY', 'NA_CZTERY_KOLA']);
export const wheelsSeasonEnum = z.enum(['LATO', 'ZIMA', 'WIELOSEZONOWE']);
export const listingStatusEnum = z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']);

// Pomocnicze koercje
const optInt = z.coerce.number().int().nullish();
const optDec = z.union([z.number(), z.string()]).nullish();
const optDate = z.coerce.date().nullish();
const optStr = z.string().nullish();

// Wartości wyposażenia przypisane do ogłoszenia
export const equipmentValueSchema = z.object({
  fieldId: z.string().min(1),
  value: z.string(), // BOOLEAN: "true"/"false"; ENUM: opcja; MULTI: JSON tablicy; TEXT: tekst
});

export const createListingSchema = z.object({
  status: listingStatusEnum.optional(),

  // Identyfikacja
  vin: z.string().min(1, 'VIN jest wymagany'),
  numerRejestracyjny: optStr,
  rokProdukcji: optInt,
  marka: z.string().min(1, 'Marka jest wymagana'),
  model: z.string().min(1, 'Model jest wymagany'),
  wersja: optStr,
  nadwozie: optStr,
  segment: optStr,

  // Rejestracja / przebieg
  dataRejestracji: optDate,
  data1stRejestracji: optDate,
  przebieg: optInt,

  // Napęd / silnik
  silnikPojemnosc: optInt,
  silnikNazwa: optStr,
  moc: optInt,
  rodzajPaliwa: fuelEnum.nullish(),
  skrzyniaRodzaj: gearboxEnum.nullish(),
  skrzyniaNazwa: optStr,
  naped: driveEnum.nullish(),

  // Wygląd
  kolorZewnetrzny: optStr,
  kolorNazwa: optStr,
  tapicerkaRodzaj: optStr,
  tapicerkaNazwa: optStr,
  kola: optStr,
  kolaSezon: wheelsSeasonEnum.nullish(),
  liczbaMiejsc: optInt,
  liczbaDrzwi: optInt,

  // Elektryk
  stanBaterii: optInt,

  // Zakup / VAT / cena
  rodzajZakupu: optStr,
  cenaNetto: optDec,
  cenaBrutto: optDec,
  vat: optDec,
  vatStawka: optInt,
  czyPowypadkowy: z.boolean().optional(),

  opis: optStr,

  // Wyposażenie (opcjonalnie wraz z tworzeniem)
  equipment: z.array(equipmentValueSchema).optional(),
});

export const updateListingSchema = createListingSchema.partial().extend({
  vin: z.string().min(1).optional(),
  marka: z.string().min(1).optional(),
  model: z.string().min(1).optional(),
});

export const setEquipmentSchema = z.object({
  equipment: z.array(equipmentValueSchema),
});

export type CreateListingInput = z.infer<typeof createListingSchema>;
export type UpdateListingInput = z.infer<typeof updateListingSchema>;
