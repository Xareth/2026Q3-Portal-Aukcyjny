/**
 * Opis: Słownik marek i modeli. Odczyt (z modelami zależnymi od marki) i dodawanie pozycji.
 * Bootstrap wypełnia słownik listą startową, gdy tabela jest pusta.
 */
import { prisma } from '../../core/database/client.js';
import { logger } from '../../core/logger/pino.js';
import { MAKES } from '../../core/data/vehicle-dictionary.js';

export const VehiclesService = {
  /** Marki z zagnieżdżonymi modelami, posortowane alfabetycznie. */
  async listMakes() {
    return prisma.carMake.findMany({
      orderBy: { name: 'asc' },
      include: { models: { orderBy: { name: 'asc' } } },
    });
  },

  /** Dodaje markę (lub zwraca istniejącą). */
  async createMake(name: string) {
    const trimmed = name.trim();
    return prisma.carMake.upsert({
      where: { name: trimmed },
      update: {},
      create: { name: trimmed },
      include: { models: { orderBy: { name: 'asc' } } },
    });
  },

  /** Dodaje model do marki (lub zwraca istniejący). */
  async createModel(makeId: string, name: string) {
    const trimmed = name.trim();
    return prisma.carModel.upsert({
      where: { makeId_name: { makeId, name: trimmed } },
      update: {},
      create: { makeId, name: trimmed },
    });
  },

  async deleteMake(id: string) {
    await prisma.carMake.delete({ where: { id } });
    return { ok: true };
  },

  async deleteModel(id: string) {
    await prisma.carModel.delete({ where: { id } });
    return { ok: true };
  },

  /** Wypełnia słownik listą startową, jeśli jest pusty (idempotentne). */
  async ensureSeed() {
    const count = await prisma.carMake.count();
    if (count > 0) return;
    logger.info('Seed słownika marek/modeli...');
    for (const [makeName, models] of Object.entries(MAKES)) {
      const make = await prisma.carMake.create({ data: { name: makeName } });
      if (models.length) {
        await prisma.carModel.createMany({
          data: models.map((m) => ({ makeId: make.id, name: m })),
          skipDuplicates: true,
        });
      }
    }
    const makes = await prisma.carMake.count();
    const modelsCount = await prisma.carModel.count();
    logger.info(`Słownik pojazdów: ${makes} marek, ${modelsCount} modeli`);
  },
};
