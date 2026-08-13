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

/**
 * Kierowanie aukcji do grup mailingowych (marek).
 *
 * `targetAll: true` = aukcja otwarta dla wszystkich dealerów; lista marek jest
 * wtedy ignorowana. `targetAll: false` wymaga co najmniej jednej marki — aukcja
 * bez grup i bez „dla wszystkich" nie byłaby widoczna dla nikogo, co w praktyce
 * zawsze jest pomyłką, a nie zamiarem.
 */
const targeting = {
  targetAll: z.boolean().optional(),
  targetMakeIds: z.array(z.string().min(1)).optional(),
};

function sprawdzGrupy(data: { targetAll?: boolean; targetMakeIds?: string[] }, ctx: z.RefinementCtx) {
  if (data.targetAll === false && !(data.targetMakeIds?.length)) {
    ctx.addIssue({
      code: 'custom',
      path: ['targetMakeIds'],
      message: 'Wskaż co najmniej jedną markę albo udostępnij aukcję wszystkim dealerom.',
    });
  }
}

export const createAuctionSchema = z
  .object({
    listingId: z.string().min(1, 'Ogłoszenie jest wymagane'),
    startAt: optDate,
    endAt: optDate,
    cenaWywolawcza: startingPrice.nullish(),
    minPostapienie: bidStep.optional(),
    antiSnipingMinutes: z.coerce.number().int().min(0).max(120).optional(),
    autostart: z.boolean().optional(), // jeśli true i startAt<=now -> ACTIVE
    // Przedaukcja: zapowiedź bez licytacji. Wymaga orientacyjnej daty (plannedAt),
    // bo bez niej nie da się ani nic zapowiedzieć, ani wyliczyć progów wysyłki.
    preAuction: z.boolean().optional(),
    plannedAt: optDate,
    ...targeting,
  })
  .superRefine((data, ctx) => {
    sprawdzGrupy(data, ctx);
    if (data.preAuction && !data.plannedAt) {
      ctx.addIssue({
        code: 'custom',
        path: ['plannedAt'],
        message: 'Podaj planowany termin aukcji — bez niego nie ma czego zapowiadać.',
      });
    }
  });

export const updateAuctionSchema = z
  .object({
    startAt: optDate,
    endAt: optDate,
    plannedAt: optDate,
    cenaWywolawcza: startingPrice.nullish(),
    minPostapienie: bidStep.optional(),
    antiSnipingMinutes: z.coerce.number().int().min(0).max(120).optional(),
    ...targeting,
  })
  .superRefine(sprawdzGrupy);

/** Ręczna wysyłka zapowiedzi („wyślij raport teraz"). */
export const sendReportSchema = z.object({
  auctionIds: z.array(z.string().min(1)).min(1, 'Wskaż co najmniej jedną przedaukcję'),
});

export const awardSchema = z.object({
  bidId: z.string().min(1, 'Wskaż ofertę do zaakceptowania'),
});

export type CreateAuctionInput = z.infer<typeof createAuctionSchema>;
export type UpdateAuctionInput = z.infer<typeof updateAuctionSchema>;
export type SendReportInput = z.infer<typeof sendReportSchema>;
