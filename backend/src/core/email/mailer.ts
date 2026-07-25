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

let cfg: SmtpCfg | null = null;
let transporter: Transporter | null = null;
let loaded = false;

/** Przeładowuje konfigurację SMTP z bazy/env i resetuje transporter. */
export async function reloadEmailConfig(): Promise<void> {
  cfg = await SettingsService.getSmtpConfig();
  transporter = null;
  loaded = true;
  logger.info(
    cfg.host && cfg.user && cfg.pass
      ? `SMTP skonfigurowany (${cfg.host}) — wysyłka e-maili aktywna.`
      : 'SMTP nieskonfigurowany — wysyłka e-maili wyłączona (linki zwracane przez API).',
  );
}

async function ensureLoaded(): Promise<void> {
  if (!loaded) await reloadEmailConfig();
}

export function isEmailConfigured(): boolean {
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

/** Wysyła e-mail. Zwraca true, jeśli faktycznie wysłano; false, jeśli SMTP nieaktywny lub błąd. */
export async function sendMail(mail: MailInput): Promise<boolean> {
  await ensureLoaded();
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
