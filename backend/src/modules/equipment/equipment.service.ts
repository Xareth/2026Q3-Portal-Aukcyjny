/**
 * Opis: Słownik wyposażenia — grupy (SHOW_*) i pola (cechy). Definiowalny przez importera.
 */
import { prisma } from '../../core/database/client.js';
import { NotFoundError } from '../../core/exceptions/ApiError.js';
import type {
  CreateGroupInput,
  UpdateGroupInput,
  CreateFieldInput,
  UpdateFieldInput,
} from './equipment.schemas.js';

export const EquipmentService = {
  /** Pełny słownik: grupy z polami, posortowane. */
  async dictionary(includeInactive = false) {
    const groups = await prisma.equipmentGroup.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: { order: 'asc' },
      include: {
        fields: {
          where: includeInactive ? undefined : { isActive: true },
          orderBy: { order: 'asc' },
        },
      },
    });
    return groups;
  },

  async createGroup(input: CreateGroupInput) {
    return prisma.equipmentGroup.create({ data: input });
  },

  async updateGroup(id: string, input: UpdateGroupInput) {
    const g = await prisma.equipmentGroup.findUnique({ where: { id } });
    if (!g) throw new NotFoundError('Nie znaleziono grupy wyposażenia.');
    return prisma.equipmentGroup.update({ where: { id }, data: input });
  },

  async deleteGroup(id: string) {
    const g = await prisma.equipmentGroup.findUnique({ where: { id } });
    if (!g) throw new NotFoundError('Nie znaleziono grupy wyposażenia.');
    await prisma.equipmentGroup.delete({ where: { id } });
    return { ok: true };
  },

  async createField(input: CreateFieldInput) {
    return prisma.equipmentField.create({
      data: {
        groupId: input.groupId,
        code: input.code,
        name: input.name,
        type: input.type,
        options: input.options ?? [],
        order: input.order ?? 0,
        isActive: input.isActive ?? true,
      },
    });
  },

  async updateField(id: string, input: UpdateFieldInput) {
    const f = await prisma.equipmentField.findUnique({ where: { id } });
    if (!f) throw new NotFoundError('Nie znaleziono pola wyposażenia.');
    return prisma.equipmentField.update({ where: { id }, data: input });
  },

  async deleteField(id: string) {
    const f = await prisma.equipmentField.findUnique({ where: { id } });
    if (!f) throw new NotFoundError('Nie znaleziono pola wyposażenia.');
    await prisma.equipmentField.delete({ where: { id } });
    return { ok: true };
  },
};
