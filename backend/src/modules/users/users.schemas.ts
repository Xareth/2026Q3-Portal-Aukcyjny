import { z } from 'zod';

export const roleEnum = z.enum(['ADMIN', 'IMPORTER_EDITOR', 'DEALER']);

export const createUserSchema = z.object({
  email: z.string().email('Nieprawidłowy adres e-mail'),
  // Hasło opcjonalne — jeśli pominięte, wysyłane jest zaproszenie (link „ustaw hasło").
  password: z.string().min(6, 'Hasło musi mieć min. 6 znaków').optional(),
  fullName: z.string().min(2, 'Imię i nazwisko jest wymagane'),
  role: roleEnum,
  companyName: z.string().optional(),
  nip: z.string().optional(),
  phone: z.string().optional(),
  isActive: z.boolean().optional(),
  sendInvite: z.boolean().optional(), // wymuś zaproszenie e-mail zamiast hasła
});

export const updateUserSchema = z.object({
  fullName: z.string().min(2).optional(),
  role: roleEnum.optional(),
  companyName: z.string().nullable().optional(),
  nip: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

export const resetPasswordSchema = z.object({
  newPassword: z.string().min(6, 'Nowe hasło musi mieć min. 6 znaków'),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
