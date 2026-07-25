/**
 * Opis: CRUD ogłoszeń pojazdów wraz z wartościami wyposażenia. Warstwa importera.
 */
import { prisma } from '../../core/database/client.js';
import { NotFoundError, BadRequestError } from '../../core/exceptions/ApiError.js';
import type { CreateListingInput, UpdateListingInput } from './listings.schemas.js';

type EquipmentValue = { fieldId: string; value: string };

/** Rozdziela dane pojazdu od tablicy wyposażenia. */
function splitInput(input: CreateListingInput | UpdateListingInput) {
  const { equipment, ...vehicle } = input as any;
  return { equipment: equipment as EquipmentValue[] | undefined, vehicle };
}

const listingInclude = {
  photos: { orderBy: [{ isMain: 'desc' as const }, { order: 'asc' as const }] },
  equipment: { include: { field: { include: { group: true } } } },
  damages: { orderBy: { order: 'asc' as const }, include: { photos: { orderBy: { order: 'asc' as const } } } },
  auction: true,
  createdBy: { select: { id: true, fullName: true, email: true } },
};

export const ListingsService = {
  async list(params: { status?: string; search?: string }) {
    const where: any = {};
    if (params.status) where.status = params.status;
    if (params.search) {
      where.OR = [
        { vin: { contains: params.search, mode: 'insensitive' } },
        { marka: { contains: params.search, mode: 'insensitive' } },
        { model: { contains: params.search, mode: 'insensitive' } },
        { numerRejestracyjny: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    return prisma.listing.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        photos: { where: { isMain: true }, take: 1 },
        auction: { select: { id: true, status: true, endAt: true } },
        _count: { select: { photos: true } },
      },
    });
  },

  async get(id: string) {
    const listing = await prisma.listing.findUnique({ where: { id }, include: listingInclude });
    if (!listing) throw new NotFoundError('Nie znaleziono ogłoszenia.');
    return listing;
  },

  async create(input: CreateListingInput, userId: string) {
    const { equipment, vehicle } = splitInput(input);
    const listing = await prisma.listing.create({
      data: {
        ...vehicle,
        czyPowypadkowy: vehicle.czyPowypadkowy ?? false,
        createdById: userId,
        equipment: equipment && equipment.length
          ? { create: equipment.map((e) => ({ fieldId: e.fieldId, value: e.value })) }
          : undefined,
      },
      include: listingInclude,
    });
    return listing;
  },

  async update(id: string, input: UpdateListingInput) {
    const existing = await prisma.listing.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Nie znaleziono ogłoszenia.');
    const { equipment, vehicle } = splitInput(input);

    return prisma.$transaction(async (tx) => {
      await tx.listing.update({ where: { id }, data: vehicle });
      if (equipment) {
        await tx.listingEquipment.deleteMany({ where: { listingId: id } });
        if (equipment.length) {
          await tx.listingEquipment.createMany({
            data: equipment.map((e) => ({ listingId: id, fieldId: e.fieldId, value: e.value })),
          });
        }
      }
      return tx.listing.findUnique({ where: { id }, include: listingInclude });
    });
  },

  async setEquipment(id: string, equipment: EquipmentValue[]) {
    const existing = await prisma.listing.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Nie znaleziono ogłoszenia.');
    await prisma.$transaction([
      prisma.listingEquipment.deleteMany({ where: { listingId: id } }),
      prisma.listingEquipment.createMany({
        data: equipment.map((e) => ({ listingId: id, fieldId: e.fieldId, value: e.value })),
      }),
    ]);
    return this.get(id);
  },

  async setStatus(id: string, status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED') {
    const existing = await prisma.listing.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Nie znaleziono ogłoszenia.');
    return prisma.listing.update({ where: { id }, data: { status }, include: listingInclude });
  },

  async remove(id: string) {
    const existing = await prisma.listing.findUnique({ where: { id }, include: { auction: { include: { bids: true } } } });
    if (!existing) throw new NotFoundError('Nie znaleziono ogłoszenia.');
    if (existing.auction && existing.auction.bids.length > 0) {
      throw new BadRequestError('Nie można usunąć ogłoszenia z aukcją, która ma złożone oferty. Zarchiwizuj je zamiast usuwać.');
    }
    await prisma.listing.delete({ where: { id } });
    return { ok: true };
  },
};
