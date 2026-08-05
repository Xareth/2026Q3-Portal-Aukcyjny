import { z } from 'zod';
import {
  plainText, optionalPlainText, passwordSchema,
  optionalNipSchema, optionalPhoneSchema,
} from '../../core/utils/validators.js';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Nieprawidłowy adres e-mail'),
  password: z.string().min(1, 'Hasło jest wymagane'),
});

export const registerDealerSchema = z.object({
  email: z.string().trim().toLowerCase().email('Nieprawidłowy adres e-mail'),
  password: passwordSchema,
  fullName: plainText(2, 120, 'Imię i nazwisko'),
  companyName: plainText(2, 160, 'Nazwa firmy'),
  nip: optionalNipSchema,
  phone: optionalPhoneSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Podaj aktualne hasło'),
  newPassword: passwordSchema,
});

export const updateProfileSchema = z.object({
  fullName: plainText(2, 120, 'Imię i nazwisko').optional(),
  phone: optionalPhoneSchema,
  companyName: optionalPlainText(160, 'Nazwa firmy'),
  nip: optionalNipSchema,
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Nieprawidłowy adres e-mail'),
});

export const setPasswordSchema = z.object({
  token: z.string().min(10, 'Nieprawidłowy token'),
  newPassword: passwordSchema,
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterDealerInput = z.infer<typeof registerDealerSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
