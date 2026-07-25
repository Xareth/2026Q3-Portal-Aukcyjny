/**
 * Opis: Trasy słowników prostych (paliwa, segmenty, kolory, VAT, rodzaje zakupu).
 * Odczyt dla zalogowanych, edycja dla importera.
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { DictionariesService, KINDS, type DictKind } from './dictionaries.service.js';
import { verifyAuth, requireImporter } from '../../core/middlewares/auth.js';
import { BadRequestError } from '../../core/exceptions/ApiError.js';

const itemSchema = z.object({
  name: z.string().min(1),
  showsBattery: z.boolean().optional(),
  appliesVat: z.boolean().optional(),
  numValue: z.number().nullable().optional(),
  colorHex: z.string().nullable().optional(),
  order: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

function assertKind(kind: string): DictKind {
  if (!(KINDS as readonly string[]).includes(kind)) throw new BadRequestError('Nieznany typ słownika.');
  return kind as DictKind;
}

export const dictionariesRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  app.get('/api/dictionaries/:kind', { preHandler: [verifyAuth] }, async (request) => {
    const kind = assertKind((request.params as { kind: string }).kind);
    const { all } = request.query as { all?: string };
    const includeInactive = all === '1' && request.authUser!.role !== 'DEALER';
    return DictionariesService.list(kind, includeInactive);
  });

  app.post('/api/dictionaries/:kind', { preHandler: [verifyAuth, requireImporter] }, async (request, reply) => {
    const kind = assertKind((request.params as { kind: string }).kind);
    const input = itemSchema.parse(request.body);
    return reply.status(201).send(await DictionariesService.create(kind, input));
  });

  app.patch('/api/dictionaries/item/:id', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    const input = itemSchema.partial().parse(request.body);
    return DictionariesService.update(id, input);
  });

  app.delete('/api/dictionaries/item/:id', { preHandler: [verifyAuth, requireImporter] }, async (request) => {
    const { id } = request.params as { id: string };
    return DictionariesService.remove(id);
  });
};
