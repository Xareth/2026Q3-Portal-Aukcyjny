/**
 * Opis: Trasy ustawień portalu. Publiczny odczyt brandingu; branding + SMTP tylko dla administratora.
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { SettingsService } from './settings.service.js';
import { verifyAuth, requireAdmin } from '../../core/middlewares/auth.js';
import { BadRequestError } from '../../core/exceptions/ApiError.js';
import { reloadEmailConfig, isEmailConfigured, sendMail } from '../../core/email/mailer.js';

const brandingSchema = z.object({
  portalName: z.string().max(120).optional(),
  contactPhone: z.string().max(60).optional(),
  contactEmail: z.string().max(160).optional(),
  contactPersonName: z.string().max(120).optional(),
  helpText: z.string().max(4000).optional(),
});

const smtpSchema = z.object({
  smtpHost: z.string().max(200).optional(),
  smtpPort: z.union([z.string(), z.number()]).optional(),
  smtpSecure: z.union([z.string(), z.boolean()]).optional(),
  smtpUser: z.string().max(200).optional(),
  smtpFrom: z.string().max(200).optional(),
  smtpPass: z.string().max(400).optional(), // puste = bez zmian
});

export const settingsRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Publiczny branding (używany m.in. na stronie logowania) — bez autoryzacji, bez SMTP
  app.get('/api/settings/public', async () => {
    return SettingsService.getPublic();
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

  // Test wysyłki e-maila (admin) — wysyła do własnego adresu
  app.post('/api/settings/email/test', { preHandler: [verifyAuth, requireAdmin] }, async (request) => {
    await reloadEmailConfig();
    if (!isEmailConfigured()) return { ok: false, error: 'SMTP nie jest skonfigurowany.' };
    const to = request.authUser!.email;
    const emailed = await sendMail({
      to,
      subject: 'Test SMTP — Portal Aukcyjny',
      html: '<p>To jest wiadomość testowa z portalu aukcyjnego. Konfiguracja SMTP działa ✅</p>',
      text: 'To jest wiadomość testowa z portalu aukcyjnego. Konfiguracja SMTP działa.',
    });
    return emailed ? { ok: true, to } : { ok: false, error: 'Nie udało się wysłać — sprawdź dane SMTP.' };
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
