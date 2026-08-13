/**
 * Opis: Słownik marek i modeli. Odczyt (z modelami zależnymi od marki) i dodawanie pozycji.
 * Bootstrap wypełnia słownik listą startową, gdy tabela jest pusta.
 */
import { prisma } from '../../core/database/client.js';
import { logger } from '../../core/logger/pino.js';
import { BadRequestError, NotFoundError } from '../../core/exceptions/ApiError.js';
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

  /** Zmiana nazwy marki. Jeśli nazwa już istnieje → scalenie (modele przenoszone do docelowej). */
  async renameMake(id: string, name: string) {
    const trimmed = name.trim();
    const current = await prisma.carMake.findUnique({ where: { id }, include: { models: true } });
    if (!current) throw new Error('Nie znaleziono marki.');

    const target = await prisma.carMake.findFirst({ where: { name: trimmed, NOT: { id } } });
    if (target) {
      // Scalenie: przenieś modele do docelowej marki (bez duplikatów), usuń źródłową
      for (const m of current.models) {
        await prisma.carModel.upsert({
          where: { makeId_name: { makeId: target.id, name: m.name } },
          update: {},
          create: { makeId: target.id, name: m.name },
        });
      }
      await prisma.carMake.delete({ where: { id } });
      const merged = await prisma.carMake.findUnique({ where: { id: target.id }, include: { models: { orderBy: { name: 'asc' } } } });
      return { merged: true, make: merged };
    }

    const updated = await prisma.carMake.update({
      where: { id },
      data: { name: trimmed },
      include: { models: { orderBy: { name: 'asc' } } },
    });
    return { merged: false, make: updated };
  },

  /** Zmiana nazwy modelu. Jeśli nazwa już istnieje w tej marce → scalenie (usunięcie duplikatu). */
  async renameModel(id: string, name: string) {
    const trimmed = name.trim();
    const model = await prisma.carModel.findUnique({ where: { id } });
    if (!model) throw new Error('Nie znaleziono modelu.');

    const target = await prisma.carModel.findFirst({
      where: { makeId: model.makeId, name: trimmed, NOT: { id } },
    });
    if (target) {
      // Scalenie: model nie ma rekordów zależnych — usuwamy duplikat, zostaje docelowy
      await prisma.carModel.delete({ where: { id } });
      return { merged: true, model: target };
    }

    const updated = await prisma.carModel.update({ where: { id }, data: { name: trimmed } });
    return { merged: false, model: updated };
  },

  /**
   * Usuwa markę ze słownika.
   *
   * Marka pełni też rolę grupy mailingowej, a klucze obce są kaskadowe — usunięcie
   * marki używanej przez dealerów albo aukcje po cichu zabrałoby dealerom dostęp
   * do aukcji (albo, przy ostatniej grupie aukcji, otworzyłoby ją na oślep).
   * Dlatego zamiast kasować, mówimy wprost, co blokuje.
   */
  async deleteMake(id: string) {
    const [marka, dealerzy, aukcje] = await Promise.all([
      prisma.carMake.findUnique({ where: { id }, select: { name: true } }),
      prisma.dealerMake.count({ where: { makeId: id } }),
      prisma.auctionTargetMake.count({ where: { makeId: id } }),
    ]);
    if (!marka) throw new NotFoundError('Nie znaleziono marki.');
    if (dealerzy || aukcje) {
      const powody = [
        dealerzy ? `dealerów z tą marką: ${dealerzy}` : null,
        aukcje ? `aukcji kierowanych do tej grupy: ${aukcje}` : null,
      ].filter(Boolean).join(', ');
      throw new BadRequestError(
        `Nie można usunąć marki „${marka.name}" — jest używana jako grupa mailingowa (${powody}). `
        + 'Najpierw odepnij ją od dealerów i aukcji.',
      );
    }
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
