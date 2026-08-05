import { z } from 'zod';
import { MAX_AMOUNT } from '../../core/utils/validators.js';

const optDate = z.coerce.date().nullish();

/**
 * Cena wywoławcza i postąpienie wyznaczają siatkę dopuszczalnych kwot ofert
 * (zob. core/utils/bidding.ts), więc muszą być pełnymi złotymi — inaczej każda
 * kolejna oferta dziedziczyłaby grosze.
 */
const startingPrice = z.coerce
  .number('Cena wywoławcza musi być liczbą')
  .int('Cena wywoławcza musi być podana w pełnych złotych')
  .min(0, 'Cena wywoławcza nie może być ujemna')
  .max(MAX_AMOUNT, 'Cena wywoławcza przekracza dopuszczalny zakres');

const bidStep = z.coerce
  .number('Postąpienie musi być liczbą')
  .int('Postąpienie musi być podane w pełnych złotych')
  .min(1, 'Postąpienie musi być dodatnie')
  .max(1_000_000, 'Postąpienie przekracza dopuszczalny zakres');

export const createAuctionSchema = z.object({
  listingId: z.string().min(1, 'Ogłoszenie jest wymagane'),
  startAt: optDate,
  endAt: optDate,
  cenaWywolawcza: startingPrice.nullish(),
  minPostapienie: bidStep.optional(),
  antiSnipingMinutes: z.coerce.number().int().min(0).max(120).optional(),
  autostart: z.boolean().optional(), // jeśli true i startAt<=now -> ACTIVE
});

export const updateAuctionSchema = z.object({
  startAt: optDate,
  endAt: optDate,
  cenaWywolawcza: startingPrice.nullish(),
  minPostapienie: bidStep.optional(),
  antiSnipingMinutes: z.coerce.number().int().min(0).max(120).optional(),
});

export const awardSchema = z.object({
  bidId: z.string().min(1, 'Wskaż ofertę do zaakceptowania'),
});

export type CreateAuctionInput = z.infer<typeof createAuctionSchema>;
export type UpdateAuctionInput = z.infer<typeof updateAuctionSchema>;
