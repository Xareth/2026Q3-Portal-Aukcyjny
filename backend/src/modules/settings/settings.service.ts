/**
 * Opis: Globalne ustawienia portalu (branding + kontakt + poczta). Klucz-wartość z domyślnymi wartościami.
 * Uwaga bezpieczeństwa: sekrety (smtpPass, wzorApiToken, sesSecretAccessKey) NIGDY nie są zwracane
 * przez API ani przez publiczny endpoint brandingu — wracają wyłącznie flagi `*Set` mówiące,
 * czy wartość jest ustawiona. Zapis sekretu pustym stringiem oznacza „bez zmian”, nie „wyczyść”.
 */
import fs from 'fs';
import path from 'path';
import type { MultipartFile } from '@fastify/multipart';
import { prisma } from '../../core/database/client.js';
import { brandingDir, brandingUrl } from '../../core/utils/uploads.js';
import { saveValidatedUpload, BRANDING_FAMILIES } from '../../core/utils/fileType.js';

// Klucze publiczne (branding + kontakt) — bezpieczne do pokazania każdemu
const PUBLIC_KEYS = ['portalName', 'contactPhone', 'contactEmail', 'contactPersonName', 'helpText', 'logoUrl', 'faviconUrl'];
// Klucze SMTP — tylko admin; smtpPass nigdy nie wraca
const SMTP_TEXT_KEYS = ['smtpHost', 'smtpPort', 'smtpSecure', 'smtpUser', 'smtpFrom'];
// Integracja e-mail przez Wzór API (Amazon SES) — rozwiązanie tymczasowe.
// wzorApiToken jest wrażliwy (nigdy nie wraca) — jak smtpPass.
const WZORAPI_TEXT_KEYS = ['emailProvider', 'wzorApiUrl'];
// Bezpośrednia integracja z Amazon SES (API SESv2, klucze IAM).
// sesSecretAccessKey jest wrażliwy (nigdy nie wraca) — jak smtpPass.
const SES_TEXT_KEYS = ['sesRegion', 'sesAccessKeyId', 'sesFrom', 'sesFromName', 'sesConfigurationSet'];
// Klucze edytowalne tekstowo w brandingu (logo/favicon przez upload).
// `regulamin` edytuje admin, ale odczyt idzie osobnym, lekkim endpointem
// (nie w brandingu, bo treść bywa długa).
const TEXT_KEYS = [
  'portalName', 'contactPhone', 'contactEmail', 'contactPersonName', 'helpText',
  'regulamin', 'politykaPrywatnosci', 'preAuctionReportDays',
];
// Ustawienia aukcyjne — widoczne dla administratora, ale nie publiczne
const AUCTION_KEYS = ['preAuctionReportDays'];

const DEFAULTS: Record<string, string> = {
  portalName: 'Portal Aukcyjny',
  contactPhone: '', contactEmail: '', contactPersonName: '', helpText: '',
  logoUrl: '', faviconUrl: '', regulamin: '', politykaPrywatnosci: '',
  smtpHost: '', smtpPort: '587', smtpSecure: 'false', smtpUser: '', smtpPass: '', smtpFrom: '',
  emailProvider: 'smtp', wzorApiUrl: '', wzorApiToken: '',
  sesRegion: 'eu-central-1', sesAccessKeyId: '', sesSecretAccessKey: '',
  sesFrom: '', sesFromName: '', sesConfigurationSet: '',
  // Progi wysyłki zapowiedzi przedaukcyjnych, w dniach przed planowaną datą.
  // Domyślnie dwa miesiące i miesiąc przed terminem.
  preAuctionReportDays: '60,30',
};


async function readAll(): Promise<Record<string, string>> {
  const rows = await prisma.appSetting.findMany();
  const map = { ...DEFAULTS };
  for (const r of rows) map[r.key] = r.value;
  return map;
}

/** Kasuje z dysku plik brandingu wskazywany przez dany klucz ustawień. */
async function usunPlikBrandingu(key: string): Promise<void> {
  const row = await prisma.appSetting.findUnique({ where: { key } });
  const nazwa = row?.value ? path.basename(row.value) : '';
  if (!nazwa) return;
  try { fs.rmSync(path.join(brandingDir(), nazwa), { force: true }); } catch { /* plik wtórny wobec bazy */ }
}

function pick(map: Record<string, string>, keys: string[]) {
  return Object.fromEntries(keys.map((k) => [k, map[k] ?? '']));
}

export const SettingsService = {
  /** Publiczny widok — tylko branding/kontakt (bez SMTP). */
  async getPublic() {
    return pick(await readAll(), PUBLIC_KEYS);
  },

  /** Regulamin — treść + data ostatniej aktualizacji (osobno, bo bywa długi). */
  async getRegulamin() {
    const row = await prisma.appSetting.findUnique({ where: { key: 'regulamin' } });
    return { regulamin: row?.value ?? '', updatedAt: row?.updatedAt ?? null };
  },

  /** Polityka prywatności — dokument wymagany przy przetwarzaniu danych osobowych (RODO). */
  async getPolitykaPrywatnosci() {
    const row = await prisma.appSetting.findUnique({ where: { key: 'politykaPrywatnosci' } });
    return { politykaPrywatnosci: row?.value ?? '', updatedAt: row?.updatedAt ?? null };
  },

  /** Progi wysyłki zapowiedzi przedaukcyjnych (CSV dni, np. „60,30"). */
  async getPreAuctionReportDays(): Promise<string> {
    const row = await prisma.appSetting.findUnique({ where: { key: 'preAuctionReportDays' } });
    // Pusty wpis to świadome wyłączenie automatu, więc nie podmieniamy go na domyślny.
    return row ? row.value : DEFAULTS.preAuctionReportDays;
  },

  /** Widok admina — branding + poczta, ale BEZ sekretów (zamiast nich flagi `*Set`). */
  async getAdmin() {
    const map = await readAll();
    return {
      ...pick(map, [...PUBLIC_KEYS, ...SMTP_TEXT_KEYS, ...WZORAPI_TEXT_KEYS, ...SES_TEXT_KEYS, ...AUCTION_KEYS]),
      smtpPassSet: !!map.smtpPass || !!process.env.SMTP_PASS,
      smtpFromEnv: !map.smtpHost && !!process.env.SMTP_HOST, // czy konfiguracja pochodzi z env
      wzorApiTokenSet: !!map.wzorApiToken,
      sesSecretSet: !!map.sesSecretAccessKey || !!(process.env.SES_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY),
      // Klucze z env pozwalają skonfigurować SES bez trzymania sekretu w bazie
      // (na produkcji przez zmienne kontenera) — panel ma to pokazać.
      sesFromEnv: !map.sesAccessKeyId && !!(process.env.SES_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID),
    };
  },

  /** Konfiguracja dostawcy e-mail (SMTP, Wzór API lub Amazon SES) — do użytku mailera. */
  async getEmailProviderConfig() {
    const map = await readAll();
    return {
      provider: map.emailProvider || 'smtp',
      wzorApiUrl: map.wzorApiUrl || '',
      wzorApiToken: map.wzorApiToken || '',
    };
  },

  /**
   * Pełna konfiguracja Amazon SES (z sekretem) — TYLKO do użytku wewnętrznego
   * (mailer, test połączenia). Baza ma pierwszeństwo, env jest fallbackiem.
   */
  async getSesConfig() {
    const map = await readAll();
    // Klucz i sekret muszą pochodzić z jednego źródła. Mieszanie ID z bazy
    // z sekretem z env daje parę, która nigdy nie zadziała, a błąd z AWS
    // („signature does not match”) niczego nie tłumaczy.
    const zBazy = !!map.sesAccessKeyId;
    return {
      region: map.sesRegion || process.env.SES_REGION || process.env.AWS_REGION || 'eu-central-1',
      accessKeyId: zBazy ? map.sesAccessKeyId : (process.env.SES_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID || ''),
      secretAccessKey: zBazy
        ? map.sesSecretAccessKey
        : (process.env.SES_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY || ''),
      from: map.sesFrom || process.env.SES_FROM || '',
      fromName: map.sesFromName || process.env.SES_FROM_NAME || '',
      configurationSet: map.sesConfigurationSet || process.env.SES_CONFIGURATION_SET || '',
    };
  },

  /** Zapis konfiguracji SES. Sekret aktualizowany tylko gdy podany (puste = bez zmian). */
  async updateSes(values: Record<string, string | undefined>) {
    const ops = [];
    for (const key of SES_TEXT_KEYS) {
      if (values[key] !== undefined) {
        const value = values[key] ?? '';
        ops.push(prisma.appSetting.upsert({ where: { key }, update: { value }, create: { key, value } }));
      }
    }
    if (values.sesSecretAccessKey) {
      ops.push(prisma.appSetting.upsert({
        where: { key: 'sesSecretAccessKey' },
        update: { value: values.sesSecretAccessKey },
        create: { key: 'sesSecretAccessKey', value: values.sesSecretAccessKey },
      }));
    }
    if (ops.length) await prisma.$transaction(ops);
    return this.getAdmin();
  },

  /** Kasuje sekret SES z bazy (np. by wrócić do kluczy ze zmiennych środowiskowych). */
  async clearSesSecret() {
    await prisma.$transaction([
      prisma.appSetting.upsert({ where: { key: 'sesSecretAccessKey' }, update: { value: '' }, create: { key: 'sesSecretAccessKey', value: '' } }),
      prisma.appSetting.upsert({ where: { key: 'sesAccessKeyId' }, update: { value: '' }, create: { key: 'sesAccessKeyId', value: '' } }),
    ]);
    return this.getAdmin();
  },

  /** Zapis integracji e-mail przez Wzór API. Token aktualizowany tylko gdy podany. */
  async updateWzorApi(values: Record<string, string | undefined>) {
    const ops = [];
    for (const key of WZORAPI_TEXT_KEYS) {
      if (values[key] !== undefined) {
        const value = values[key] ?? '';
        ops.push(prisma.appSetting.upsert({ where: { key }, update: { value }, create: { key, value } }));
      }
    }
    if (values.wzorApiToken) {
      ops.push(prisma.appSetting.upsert({ where: { key: 'wzorApiToken' }, update: { value: values.wzorApiToken }, create: { key: 'wzorApiToken', value: values.wzorApiToken } }));
    }
    if (ops.length) await prisma.$transaction(ops);
    return this.getAdmin();
  },

  /** Pełna konfiguracja SMTP (z hasłem) — TYLKO do użytku wewnętrznego (mailer). */
  async getSmtpConfig() {
    const map = await readAll();
    return {
      host: map.smtpHost || process.env.SMTP_HOST || '',
      port: parseInt(map.smtpPort || process.env.SMTP_PORT || '587') || 587,
      secure: (map.smtpSecure || process.env.SMTP_SECURE) === 'true',
      user: map.smtpUser || process.env.SMTP_USER || '',
      pass: map.smtpPass || process.env.SMTP_PASS || '',
      from: map.smtpFrom || process.env.SMTP_FROM || map.smtpUser || process.env.SMTP_USER || '',
    };
  },

  /** Zapis pól brandingu/kontaktu. */
  async setMany(values: Record<string, string>) {
    const entries = Object.entries(values).filter(([k]) => TEXT_KEYS.includes(k));
    await prisma.$transaction(
      entries.map(([key, value]) =>
        prisma.appSetting.upsert({ where: { key }, update: { value: value ?? '' }, create: { key, value: value ?? '' } }),
      ),
    );
    return this.getPublic();
  },

  /** Zapis konfiguracji SMTP. Hasło aktualizowane tylko gdy podane (puste = bez zmian). */
  async updateSmtp(values: Record<string, string | undefined>) {
    const ops = [];
    for (const key of SMTP_TEXT_KEYS) {
      if (values[key] !== undefined) {
        const value = values[key] ?? '';
        ops.push(prisma.appSetting.upsert({ where: { key }, update: { value }, create: { key, value } }));
      }
    }
    // Hasło: aktualizuj tylko jeśli podano niepuste (żeby nie kasować istniejącego)
    if (values.smtpPass) {
      ops.push(prisma.appSetting.upsert({ where: { key: 'smtpPass' }, update: { value: values.smtpPass }, create: { key: 'smtpPass', value: values.smtpPass } }));
    }
    if (ops.length) await prisma.$transaction(ops);
    return this.getAdmin();
  },

  /** Wyczyść hasło SMTP (np. by wrócić do konfiguracji z env). */
  async clearSmtpPass() {
    await prisma.appSetting.upsert({ where: { key: 'smtpPass' }, update: { value: '' }, create: { key: 'smtpPass', value: '' } });
    return this.getAdmin();
  },

  async uploadBranding(kind: 'logo' | 'favicon', file: MultipartFile) {
    // Weryfikacja po zawartości; SVG dodatkowo odrzucane, gdy zawiera skrypty.
    const dir = brandingDir();
    const saved = await saveValidatedUpload(file, dir, BRANDING_FAMILIES);
    const filename = saved.filename;

    const key = kind === 'logo' ? 'logoUrl' : 'faviconUrl';
    // Podmiana logo zostawiała poprzedni plik na dysku na zawsze.
    await usunPlikBrandingu(key);
    const url = brandingUrl(filename);
    await prisma.appSetting.upsert({ where: { key }, update: { value: url }, create: { key, value: url } });
    return this.getPublic();
  },

  async clearBranding(kind: 'logo' | 'favicon') {
    const key = kind === 'logo' ? 'logoUrl' : 'faviconUrl';
    await usunPlikBrandingu(key);
    await prisma.appSetting.upsert({ where: { key }, update: { value: '' }, create: { key, value: '' } });
    return this.getPublic();
  },
};
