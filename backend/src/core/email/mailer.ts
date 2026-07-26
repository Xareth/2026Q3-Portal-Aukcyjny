/**
 * Opis: Wysyłka e-maili przez SMTP (nodemailer). Konfiguracja pochodzi z ustawień w bazie
 * (panel admina) z fallbackiem do zmiennych środowiskowych. Konfigurację można przeładować
 * w locie po zapisie w panelu (reloadEmailConfig).
 *
 * Jeśli SMTP nie jest skonfigurowany, wysyłka jest wyłączona (no-op) — portal działa bez maili,
 * a linki zaproszeń/resetu i tak zwraca API.
 */
import nodemailer, { type Transporter } from 'nodemailer';
import { logger } from '../logger/pino.js';
import { SettingsService } from '../../modules/settings/settings.service.js';

interface SmtpCfg {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

interface ProviderCfg {
  provider: string; // 'smtp' | 'wzorapi'
  wzorApiUrl: string;
  wzorApiToken: string;
}

let cfg: SmtpCfg | null = null;
let providerCfg: ProviderCfg | null = null;
let transporter: Transporter | null = null;
let loaded = false;

/** Czy skonfigurowano wysyłkę przez Wzór API (Amazon SES) — rozwiązanie tymczasowe. */
function wzorApiActive(): boolean {
  return !!(providerCfg && providerCfg.provider === 'wzorapi' && providerCfg.wzorApiUrl && providerCfg.wzorApiToken);
}

/** Przeładowuje konfigurację poczty (SMTP + Wzór API) z bazy/env i resetuje transporter. */
export async function reloadEmailConfig(): Promise<void> {
  cfg = await SettingsService.getSmtpConfig();
  providerCfg = await SettingsService.getEmailProviderConfig();
  transporter = null;
  loaded = true;
  if (wzorApiActive()) {
    logger.info(`E-mail przez Wzór API/SES (${providerCfg!.wzorApiUrl}) — wysyłka aktywna (rozwiązanie tymczasowe).`);
  } else {
    logger.info(
      cfg.host && cfg.user && cfg.pass
        ? `SMTP skonfigurowany (${cfg.host}) — wysyłka e-maili aktywna.`
        : 'Poczta nieskonfigurowana — wysyłka e-maili wyłączona (linki zwracane przez API).',
    );
  }
}

async function ensureLoaded(): Promise<void> {
  if (!loaded) await reloadEmailConfig();
}

export function isEmailConfigured(): boolean {
  if (wzorApiActive()) return true;
  return !!(cfg && cfg.host && cfg.user && cfg.pass);
}

function getTransporter(): Transporter | null {
  if (!cfg || !cfg.host || !cfg.user || !cfg.pass) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: { user: cfg.user, pass: cfg.pass },
    });
  }
  return transporter;
}

export interface MailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

/** Wysyłka przez Wzór API (POST /api/email/send, Bearer token, Amazon SES). */
async function sendViaWzorApi(mail: MailInput): Promise<boolean> {
  const base = providerCfg!.wzorApiUrl.replace(/\/+$/, '');
  try {
    const res = await fetch(`${base}/api/email/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${providerCfg!.wzorApiToken}` },
      body: JSON.stringify({
        to: mail.to,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        sourceApp: 'portal-aukcyjny',
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) {
      logger.info({ to: mail.to, subject: mail.subject }, 'E-mail wysłany (Wzór API/SES)');
      return true;
    }
    const body = await res.text().catch(() => '');
    logger.error({ status: res.status, body: body.slice(0, 300), to: mail.to }, 'Błąd wysyłki e-maila (Wzór API)');
    return false;
  } catch (err) {
    logger.error({ err, to: mail.to }, 'Błąd połączenia z Wzór API (SES)');
    return false;
  }
}

/** Wysyła e-mail. Zwraca true, jeśli faktycznie wysłano; false, jeśli poczta nieaktywna lub błąd. */
export async function sendMail(mail: MailInput): Promise<boolean> {
  await ensureLoaded();

  // Rozwiązanie tymczasowe: wysyłka przez Wzór API (Amazon SES) ma priorytet, gdy wybrana.
  if (wzorApiActive()) {
    return sendViaWzorApi(mail);
  }

  const t = getTransporter();
  if (!t) return false;
  const from = cfg!.from || cfg!.user;
  try {
    await t.sendMail({ from, to: mail.to, subject: mail.subject, html: mail.html, text: mail.text });
    logger.info({ to: mail.to, subject: mail.subject }, 'E-mail wysłany');
    return true;
  } catch (err) {
    logger.error({ err, to: mail.to }, 'Błąd wysyłki e-maila');
    return false;
  }
}

/** Wysyła e-mail bez blokowania (fire-and-forget) — do powiadomień. */
export function sendMailAsync(mail: MailInput): void {
  sendMail(mail).catch((err) => logger.error({ err }, 'Błąd wysyłki e-maila (async)'));
}
