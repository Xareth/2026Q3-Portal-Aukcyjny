import { z } from 'zod';

export const submitRegistrationSchema = z.object({
  email: z.string().email('Nieprawidłowy adres e-mail'),
  fullName: z.string().min(2, 'Podaj imię i nazwisko'),
  companyName: z.string().max(200).optional(),
  nip: z.string().max(30).optional(),
  phone: z.string().max(40).optional(),
  message: z.string().max(2000).optional(),
});

export const rejectSchema = z.object({
  note: z.string().max(1000).optional(),
});

export type SubmitRegistrationInput = z.infer<typeof submitRegistrationSchema>;
