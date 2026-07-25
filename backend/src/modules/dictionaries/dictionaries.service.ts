/**
 * Opis: Słowniki proste (FUEL / SEGMENT / COLOR). Odczyt, dodawanie, edycja, usuwanie.
 * Bootstrap wypełnia każdy słownik listą startową, gdy jest pusty.
 */
import { prisma } from '../../core/database/client.js';
import { logger } from '../../core/logger/pino.js';
import { BadRequestError, NotFoundError } from '../../core/exceptions/ApiError.js';
import { FUEL_SEED, SEGMENT_SEED, COLOR_SEED, VAT_SEED, PURCHASE_SEED } from '../../core/data/simple-dictionaries.js';

export const KINDS = ['FUEL', 'SEGMENT', 'COLOR', 'VAT', 'PURCHASE_TYPE'] as const;
export type DictKind = (typeof KINDS)[number];

export interface DictItemInput {
  name: string;
  showsBattery?: boolean;
  appliesVat?: boolean;
  numValue?: number | null;
  colorHex?: string | null;
  order?: number;
  isActive?: boolean;
}

export const DictionariesService = {
  async list(kind: DictKind, includeInactive = false) {
    return prisma.simpleDictItem.findMany({
      where: { kind, ...(includeInactive ? {} : { isActive: true }) },
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
    });
  },

  async create(kind: DictKind, input: DictItemInput) {
    if (!KINDS.includes(kind)) throw new BadRequestError('Nieznany typ słownika.');
    return prisma.simpleDictItem.upsert({
      where: { kind_name: { kind, name: input.name.trim() } },
      update: {},
      create: {
        kind,
        name: input.name.trim(),
        showsBattery: input.showsBattery ?? false,
        appliesVat: input.appliesVat ?? false,
        numValue: input.numValue ?? null,
        colorHex: input.colorHex ?? null,
        order: input.order ?? 0,
      },
    });
  },

  async update(id: string, input: Partial<DictItemInput>) {
    const item = await prisma.simpleDictItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundError('Nie znaleziono pozycji słownika.');

    // Zmiana nazwy na istniejącą w tym samym słowniku → usuń duplikat (scalenie)
    if (input.name && input.name.trim() !== item.name) {
      const dup = await prisma.simpleDictItem.findFirst({
        where: { kind: item.kind, name: input.name.trim(), NOT: { id } },
      });
      if (dup) {
        await prisma.simpleDictItem.delete({ where: { id } });
        return { ...dup, merged: true };
      }
    }

    return prisma.simpleDictItem.update({
      where: { id },
      data: {
        name: input.name?.trim(),
        showsBattery: input.showsBattery,
        appliesVat: input.appliesVat,
        numValue: input.numValue,
        colorHex: input.colorHex,
        order: input.order,
        isActive: input.isActive,
      },
    });
  },

  async remove(id: string) {
    await prisma.simpleDictItem.delete({ where: { id } });
    return { ok: true };
  },

  /** Wypełnia słowniki startowo, jeśli puste (idempotentne). */
  async ensureSeed() {
    const total = await prisma.simpleDictItem.count();
    if (total > 0) return;
    logger.info('Seed słowników prostych (paliwa / segmenty / kolory)...');

    await prisma.simpleDictItem.createMany({
      data: FUEL_SEED.map((f, i) => ({ kind: 'FUEL', name: f.name, showsBattery: f.showsBattery, order: i })),
      skipDuplicates: true,
    });
    await prisma.simpleDictItem.createMany({
      data: SEGMENT_SEED.map((s, i) => ({ kind: 'SEGMENT', name: s, order: i })),
      skipDuplicates: true,
    });
    await prisma.simpleDictItem.createMany({
      data: COLOR_SEED.map(([name, hex], i) => ({ kind: 'COLOR', name, colorHex: hex, order: i })),
      skipDuplicates: true,
    });
    await prisma.simpleDictItem.createMany({
      data: VAT_SEED.map(([name, val], i) => ({ kind: 'VAT', name, numValue: val, order: i })),
      skipDuplicates: true,
    });
    await prisma.simpleDictItem.createMany({
      data: PURCHASE_SEED.map(([name, applies], i) => ({ kind: 'PURCHASE_TYPE', name, appliesVat: applies, order: i })),
      skipDuplicates: true,
    });
    logger.info('Słowniki proste zaseedowane.');
  },
};
