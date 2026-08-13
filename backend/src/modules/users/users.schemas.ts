import { z } from 'zod';
import {
  plainText, optionalPlainText, passwordSchema,
  optionalNipSchema, optionalPhoneSchema,
} from '../../core/utils/validators.js';

export const roleEnum = z.enum(['ADMIN', 'IMPORTER_EDITOR', 'DEALER']);

/**
 * Marki (grupy mailingowe) przypisane dealerowi. Pusta tablica jest poprawna
 * i oznacza „tylko aukcje otwarte dla wszystkich" — pominięcie pola przy edycji
 * zostawia dotychczasowe przypisania bez zmian.
 */
const makeIds = z.array(z.string().min(1)).optional();

export const createUserSchema = z.object({
  email: z.string().trim().toLowerCase().email('Nieprawidłowy adres e-mail'),
  // Hasło opcjonalne — jeśli pominięte, wysyłane jest zaproszenie (link „ustaw hasło").
  password: passwordSchema.optional(),
  fullName: plainText(2, 120, 'Imię i nazwisko'),
  role: roleEnum,
  companyName: optionalPlainText(160, 'Nazwa firmy'),
  nip: optionalNipSchema,
  phone: optionalPhoneSchema,
  isActive: z.boolean().optional(),
  sendInvite: z.boolean().optional(), // wymuś zaproszenie e-mail zamiast hasła
  makeIds,
});

export const updateUserSchema = z.object({
  fullName: plainText(2, 120, 'Imię i nazwisko').optional(),
  role: roleEnum.optional(),
  companyName: optionalPlainText(160, 'Nazwa firmy'),
  nip: optionalNipSchema,
  phone: optionalPhoneSchema,
  isActive: z.boolean().optional(),
  makeIds,
});

export const resetPasswordSchema = z.object({
  newPassword: passwordSchema,
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
