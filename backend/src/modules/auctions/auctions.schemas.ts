import { z } from 'zod';

const optDate = z.coerce.date().nullish();
const dec = z.union([z.number(), z.string()]);

export const createAuctionSchema = z.object({
  listingId: z.string().min(1, 'Ogłoszenie jest wymagane'),
  startAt: optDate,
  endAt: optDate,
  cenaWywolawcza: dec.nullish(),
  minPostapienie: dec.optional(),
  antiSnipingMinutes: z.coerce.number().int().min(0).max(120).optional(),
  autostart: z.boolean().optional(), // jeśli true i startAt<=now -> ACTIVE
});

export const updateAuctionSchema = z.object({
  startAt: optDate,
  endAt: optDate,
  cenaWywolawcza: dec.nullish(),
  minPostapienie: dec.optional(),
  antiSnipingMinutes: z.coerce.number().int().min(0).max(120).optional(),
});

export const awardSchema = z.object({
  bidId: z.string().min(1, 'Wskaż ofertę do zaakceptowania'),
});

export type CreateAuctionInput = z.infer<typeof createAuctionSchema>;
export type UpdateAuctionInput = z.infer<typeof updateAuctionSchema>;
