/**
 * Opis: Trasy ustawień portalu. Publiczny odczyt brandingu; branding + SMTP tylko dla administratora.
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { SettingsService } from './settings.service.js';
import { verifyAuth, requireAdmin } from '../../core/middlewares/auth.js';
import { BadRequestError } from '../../core/exceptions/ApiError.js';
import {
  reloadEmailConfig, isEmailConfigured, sendMail, emailDisabledReason, activeEmailProvider,
} from '../../core/email/mailer.js';
import { checkSesStatus, sesConfigComplete } from '../../core/email/ses.js';
import { optionalPlainText, optionalPhoneSchema } from '../../core/utils/validators.js';

// Wszystkie te wartości są publikowane na trasie bez logowania (/api/settings/public)
// i renderowane na ekranie logowania, więc walidujemy format i nie wpuszczamy znaczników.
const brandingSchema = z.object({
  portalName: optionalPlainText(120, 'Nazwa portalu'),
  contactPhone: optionalPhoneSchema,
  contactEmail: z.string().trim().max(160).refine(
    (v) => v === '' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v),
    'Nieprawidłowy adres e-mail',
  ).optional(),
  contactPersonName: optionalPlainText(120, 'Osoba kontaktowa'),
  helpText: optionalPlainText(4000, 'Tekst pomocy'),
  regulamin: z.string().max(100000).optional(),
  politykaPrywatnosci: z.string().max(100000).optional(),
});

const smtpSchema = z.object({
  smtpHost: z.string().max(200).optional(),
  smtpPort: z.union([z.string(), z.number()]).optional(),
  smtpSecure: z.union([z.string(), z.boolean()]).optional(),
  smtpUser: z.string().max(200).optional(),
  smtpFrom: z.string().max(200).optional(),
  smtpPass: z.string().max(400).optional(), // puste = bez zmian
});

const wzorApiSchema = z.object({
  emailProvider: z.enum(['smtp', 'wzorapi', 'ses']).optional(),
  wzorApiUrl: z.string().max(300).optional(),
  wzorApiToken: z.string().max(600).optional(), // puste = bez zmian
});

// Regiony AWS z obsługą SES. Lista zamknięta, bo region trafia wprost do adresu
// endpointu AWS — dowolny string byłby wektorem na wypięcie ruchu na obcy host.
const SES_REGIONS = [
  'eu-central-1', 'eu-west-1', 'eu-west-2', 'eu-west-3', 'eu-north-1', 'eu-south-1',
  'us-east-1', 'us-east-2', 'us-west-1', 'us-west-2',
  'ca-central-1', 'sa-east-1',
  'ap-south-1', 'ap-southeast-1', 'ap-southeast-2', 'ap-northeast-1', 'ap-northeast-2', 'ap-northeast-3',
  'me-south-1', 'af-south-1',
] as const;

const sesSchema = z.object({
  emailProvider: z.enum(['smtp', 'wzorapi', 'ses']).optional(),
  sesRegion: z.enum(SES_REGIONS).optional(),
  sesAccessKeyId: z.string().trim().max(128).optional(),
  sesSecretAccessKey: z.string().max(256).optional(), // puste = bez zmian
  sesFrom: z.string().trim().max(160).refine(
    (v) => v === '' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v),
    'Nieprawidłowy adres nadawcy',
  ).optional(),
  // Nazwa trafia do nagłówka From — znaki sterujące pozwoliłyby wstrzyknąć własne nagłówki.
  sesFromName: z.string().trim().max(120).refine(
    (v) => !/[\r\n<>"]/.test(v),
    'Nazwa nadawcy nie może zawierać znaków < > " ani nowej linii',
  ).optional(),
  sesConfigurationSet: z.string().trim().max(120).regex(/^[\w.-]*$/, 'Nieprawidłowa nazwa zestawu konfiguracji').optional(),
});

export const settingsRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Publiczny branding (używany m.in. na stronie logowania) — bez autoryzacji, bez SMTP
  app.get('/api/settings/public', async () => {
    return SettingsService.getPublic();
  });

  // Regulamin — publiczny odczyt (podgląd dla każdego zalogowanego i na logowaniu)
  app.get('/api/settings/regulamin', async () => {
    return SettingsService.getRegulamin();
  });

  // Polityka prywatności — publiczny odczyt (wymagana informacja RODO)
  app.get('/api/settings/polityka-prywatnosci', async () => {
    return SettingsService.getPolitykaPrywatnosci();
  });

  // Pełne ustawienia dla admina (SMTP z zamaskowanym hasłem)
  app.get('/api/settings', { preHandler: [verifyAuth, requireAdmin] }, async () => {
    return SettingsService.getAdmin();
  });

  // Zapis brandingu/kontaktu (admin)
  app.put('/api/settings', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const input = brandingSchema.parse(request.body);
    return SettingsService.setMany(input as Record<string, string>);
  });

  // Zapis konfiguracji SMTP (admin) + przeładowanie mailera
  app.put('/api/settings/smtp', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const input = smtpSchema.parse(request.body);
    const values: Record<string, string | undefined> = {
      smtpHost: input.smtpHost,
      smtpPort: input.smtpPort !== undefined ? String(input.smtpPort) : undefined,
      smtpSecure: input.smtpSecure !== undefined ? String(input.smtpSecure) : undefined,
      smtpUser: input.smtpUser,
      smtpFrom: input.smtpFrom,
      smtpPass: input.smtpPass || undefined,
    };
    const result = await SettingsService.updateSmtp(values);
    await reloadEmailConfig();
    return result;
  });

  // Zapis integracji e-mail przez Wzór API (Amazon SES) — rozwiązanie tymczasowe
  app.put('/api/settings/email-provider', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const input = wzorApiSchema.parse(request.body);
    const values: Record<string, string | undefined> = {
      emailProvider: input.emailProvider,
      wzorApiUrl: input.wzorApiUrl,
      wzorApiToken: input.wzorApiToken || undefined,
    };
    const result = await SettingsService.updateWzorApi(values);
    await reloadEmailConfig();
    return result;
  });

  // Zapis konfiguracji Amazon SES (admin) + przeładowanie mailera
  app.put('/api/settings/ses', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const input = sesSchema.parse(request.body);
    const values: Record<string, string | undefined> = {
      sesRegion: input.sesRegion,
      sesAccessKeyId: input.sesAccessKeyId,
      sesFrom: input.sesFrom,
      sesFromName: input.sesFromName,
      sesConfigurationSet: input.sesConfigurationSet,
      sesSecretAccessKey: input.sesSecretAccessKey || undefined, // puste = bez zmian
    };
    await SettingsService.updateSes(values);
    // Wybór dostawcy siedzi w tym samym kluczu co dla Wzór API — zapis idzie tą samą ścieżką.
    if (input.emailProvider !== undefined) {
      await SettingsService.updateWzorApi({ emailProvider: input.emailProvider });
    }
    const result = await SettingsService.getAdmin();
    await reloadEmailConfig();
    return result;
  });

  // Usunięcie kluczy IAM z bazy (admin) — powrót do konfiguracji ze zmiennych środowiskowych
  app.delete('/api/settings/ses/klucze', { preHandler: [verifyAuth, requireAdmin] }, async () => {
    const result = await SettingsService.clearSesSecret();
    await reloadEmailConfig();
    return result;
  });

  // Diagnostyka konta SES (admin): piaskownica/produkcja, limity, zweryfikowani nadawcy
  app.get('/api/settings/ses/status', { preHandler: [verifyAuth, requireAdmin] }, async () => {
    const cfg = await SettingsService.getSesConfig();
    if (!sesConfigComplete(cfg)) {
      return { ok: false, error: 'Uzupełnij region, klucze IAM i adres nadawcy, a następnie zapisz.' };
    }
    return checkSesStatus(cfg);
  });

  // Test wysyłki e-maila (admin) — wysyła do własnego adresu, aktualnie wybranym dostawcą
  app.post('/api/settings/email/test', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    await reloadEmailConfig();
    const powod = emailDisabledReason();
    if (powod) return { ok: false, error: powod };
    const provider = activeEmailProvider();
    const nazwaDostawcy = provider === 'ses' ? 'Amazon SES' : provider === 'wzorapi' ? 'Wzór API (SES)' : 'SMTP';
    const to = request.authUser!.email;
    const emailed = await sendMail({
      to,
      subject: `Test poczty (${nazwaDostawcy}) — Portal Aukcyjny`,
      html: `<p>To jest wiadomość testowa z portalu aukcyjnego. Wysyłka przez <strong>${nazwaDostawcy}</strong> działa ✅</p>`,
      text: `To jest wiadomość testowa z portalu aukcyjnego. Wysyłka przez ${nazwaDostawcy} działa.`,
    });
    return emailed
      ? { ok: true, to, provider }
      : { ok: false, error: `Nie udało się wysłać przez ${nazwaDostawcy} — sprawdź konfigurację i logi serwera.` };
  });

  // Upload logo (admin, multipart)
  app.post('/api/settings/logo', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const file = await request.file();
    if (!file) throw new BadRequestError('Nie przesłano pliku.');
    return SettingsService.uploadBranding('logo', file);
  });

  // Upload favicon (admin, multipart)
  app.post('/api/settings/favicon', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const file = await request.file();
    if (!file) throw new BadRequestError('Nie przesłano pliku.');
    return SettingsService.uploadBranding('favicon', file);
  });

  // Usunięcie logo/favicon (admin)
  app.delete('/api/settings/:kind', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    const { kind } = request.params as { kind: string };
    if (kind !== 'logo' && kind !== 'favicon') throw new BadRequestError('Nieznany typ zasobu.');
    return SettingsService.clearBranding(kind);
  });
};
