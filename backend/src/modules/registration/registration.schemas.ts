import { z } from 'zod';
import {
  plainText, optionalPlainText, optionalNipSchema, optionalPhoneSchema,
} from '../../core/utils/validators.js';

export const submitRegistrationSchema = z.object({
  email: z.string().trim().toLowerCase().email('Nieprawidłowy adres e-mail'),
  fullName: plainText(2, 120, 'Imię i nazwisko'),
  companyName: optionalPlainText(200, 'Nazwa firmy'),
  nip: optionalNipSchema,
  phone: optionalPhoneSchema,
  message: optionalPlainText(2000, 'Wiadomość'),
});

export const rejectSchema = z.object({
  note: optionalPlainText(1000, 'Uzasadnienie'),
});

export type SubmitRegistrationInput = z.infer<typeof submitRegistrationSchema>;
