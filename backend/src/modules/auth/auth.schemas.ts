import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email('Nieprawidłowy adres e-mail'),
  password: z.string().min(1, 'Hasło jest wymagane'),
});

export const registerDealerSchema = z.object({
  email: z.string().email('Nieprawidłowy adres e-mail'),
  password: z.string().min(6, 'Hasło musi mieć min. 6 znaków'),
  fullName: z.string().min(2, 'Imię i nazwisko jest wymagane'),
  companyName: z.string().min(2, 'Nazwa firmy jest wymagana'),
  nip: z.string().min(10, 'NIP musi mieć 10 cyfr').max(13).optional(),
  phone: z.string().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Podaj aktualne hasło'),
  newPassword: z.string().min(6, 'Nowe hasło musi mieć min. 6 znaków'),
});

export const updateProfileSchema = z.object({
  fullName: z.string().min(2, 'Imię i nazwisko jest wymagane').optional(),
  phone: z.string().nullable().optional(),
  companyName: z.string().nullable().optional(),
  nip: z.string().nullable().optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email('Nieprawidłowy adres e-mail'),
});

export const setPasswordSchema = z.object({
  token: z.string().min(10, 'Nieprawidłowy token'),
  newPassword: z.string().min(6, 'Hasło musi mieć min. 6 znaków'),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterDealerInput = z.infer<typeof registerDealerSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
