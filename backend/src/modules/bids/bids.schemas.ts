import { z } from 'zod';
import { MAX_AMOUNT } from '../../core/utils/validators.js';

/**
 * Kwota oferty. Wymagany jest typ liczbowy — bez koercji z tekstu, żeby rygor
 * walidacji był taki sam jak na /award. Pełna reguła postąpienia sprawdzana jest
 * w serwisie, bo zależy od bieżącego stanu aukcji.
 */
export const placeBidSchema = z.object({
  amount: z
    .number('Kwota oferty musi być liczbą.')
    .int('Oferta musi być podana w pełnych złotych — bez groszy.')
    .positive('Kwota oferty musi być dodatnia.')
    .max(MAX_AMOUNT, `Kwota przekracza dopuszczalny zakres (${MAX_AMOUNT.toLocaleString('pl-PL')} zł).`),
});

export type PlaceBidInput = z.infer<typeof placeBidSchema>;
