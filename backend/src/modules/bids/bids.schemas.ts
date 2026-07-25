import { z } from 'zod';

export const placeBidSchema = z.object({
  amount: z.coerce.number().positive('Kwota oferty musi być dodatnia'),
});

export type PlaceBidInput = z.infer<typeof placeBidSchema>;
