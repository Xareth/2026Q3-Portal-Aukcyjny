import { z } from 'zod';

export const fieldTypeEnum = z.enum(['BOOLEAN', 'ENUM', 'MULTI', 'TEXT']);

export const createGroupSchema = z.object({
  code: z.string().min(2, 'Kod grupy jest wymagany'),
  name: z.string().min(2, 'Nazwa grupy jest wymagana'),
  order: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

export const updateGroupSchema = z.object({
  code: z.string().min(2).optional(),
  name: z.string().min(2).optional(),
  order: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

export const createFieldSchema = z.object({
  groupId: z.string().min(1, 'Grupa jest wymagana'),
  code: z.string().min(1, 'Kod pola jest wymagany'),
  name: z.string().min(1, 'Nazwa pola jest wymagana'),
  type: fieldTypeEnum.default('BOOLEAN'),
  options: z.array(z.string()).optional(),
  order: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

export const updateFieldSchema = z.object({
  groupId: z.string().optional(),
  code: z.string().min(1).optional(),
  name: z.string().min(1).optional(),
  type: fieldTypeEnum.optional(),
  options: z.array(z.string()).optional(),
  order: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;
export type CreateFieldInput = z.infer<typeof createFieldSchema>;
export type UpdateFieldInput = z.infer<typeof updateFieldSchema>;
