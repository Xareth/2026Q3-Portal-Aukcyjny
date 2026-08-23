/**
 * Opis: Bezpośrednia wysyłka przez Amazon SES (API SESv2, klucze IAM z ustawień panelu).
 *
 * W odróżnieniu od trybu „Wzór API” nie ma tu pośrednika — portal sam podpisuje żądania
 * do AWS. Dzięki temu panel może pokazać stan konta (piaskownica/produkcja, limity dobowe)
 * i listę zweryfikowanych nadawców, a błędy wracają z oryginalnym kodem AWS zamiast
 * anonimowego HTTP 500 z integratora.
 */
import {
  SESv2Client,
  SendEmailCommand,
  GetAccountCommand,
  ListEmailIdentitiesCommand,
} from '@aws-sdk/client-sesv2';
import { logger } from '../logger/pino.js';

export interface SesCfg {
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  from: string;
  fromName: string;
  configurationSet: string;
}

/** Czy komplet danych pozwala w ogóle spróbować wysyłki. */
export function sesConfigComplete(cfg: SesCfg | null): cfg is SesCfg {
  return !!(cfg && cfg.region && cfg.accessKeyId && cfg.secretAccessKey && cfg.from);
}

// Klient AWS trzyma pulę połączeń, więc tworzymy go raz na konfigurację.
// Klucz cache'a celowo pomija sekret — zmiana sekretu i tak idzie przez
// resetSesClient() z mailera po zapisie w panelu.
let client: SESv2Client | null = null;
let clientKey = '';

function getClient(cfg: SesCfg): SESv2Client {
  const key = `${cfg.region}|${cfg.accessKeyId}`;
  if (!client || clientKey !== key) {
    client?.destroy();
    client = new SESv2Client({
      region: cfg.region,
      credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
      maxAttempts: 3,
    });
    clientKey = key;
  }
  return client;
}

/** Zrzuca zbudowanego klienta — wołane po zapisie ustawień SES. */
export function resetSesClient(): void {
  client?.destroy();
  client = null;
  clientKey = '';
}

/**
 * Adres nadawcy w formacie akceptowanym przez SES.
 * Nazwa wyświetlana bywa z polskimi znakami, a nagłówek From musi być ASCII —
 * SES sam koduje wartość, ale tylko gdy nazwa jest w cudzysłowie.
 */
function formatFrom(cfg: SesCfg): string {
  if (!cfg.fromName) return cfg.from;
  const nazwa = cfg.fromName.replace(/["\\]/g, '');
  return `"${nazwa}" <${cfg.from}>`;
}

/** Wysyła jedną wiadomość przez SES. Zwraca true przy sukcesie. */
export async function sendViaSes(
  cfg: SesCfg,
  mail: { to: string; subject: string; html: string; text?: string },
): Promise<boolean> {
  try {
    const out = await getClient(cfg).send(new SendEmailCommand({
      FromEmailAddress: formatFrom(cfg),
      Destination: { ToAddresses: [mail.to] },
      ConfigurationSetName: cfg.configurationSet || undefined,
      Content: {
        Simple: {
          Subject: { Data: mail.subject, Charset: 'UTF-8' },
          Body: {
            Html: { Data: mail.html, Charset: 'UTF-8' },
            ...(mail.text ? { Text: { Data: mail.text, Charset: 'UTF-8' } } : {}),
          },
        },
      },
    }));
    logger.info({ to: mail.to, subject: mail.subject, messageId: out.MessageId }, 'E-mail wysłany (Amazon SES)');
    return true;
  } catch (err) {
    logger.error({ err, to: mail.to, region: cfg.region }, 'Błąd wysyłki e-maila (Amazon SES)');
    return false;
  }
}

export interface SesStatus {
  ok: boolean;
  error?: string;
  /** Konto poza piaskownicą — można pisać do dowolnych adresów. */
  productionAccess?: boolean;
  /** AWS wstrzymuje wysyłkę przy złych statystykach odbić/skarg. */
  sendingEnabled?: boolean;
  enforcementStatus?: string;
  max24HourSend?: number;
  sentLast24Hours?: number;
  maxSendRate?: number;
  /** Zweryfikowane adresy/domeny nadawcy w tym regionie. */
  identities?: { identity: string; type: string; verified: boolean }[];
  /** Czy adres z ustawień pokrywa się ze zweryfikowaną tożsamością. */
  fromVerified?: boolean;
}

/**
 * Odpytuje AWS o stan konta SES — panel pokazuje to obok formularza.
 * Najczęstsza przyczyna „maile nie dochodzą” to piaskownica albo niezweryfikowana
 * domena nadawcy, a jedno i drugie widać dopiero tutaj.
 */
export async function checkSesStatus(cfg: SesCfg): Promise<SesStatus> {
  try {
    const c = getClient(cfg);
    const account = await c.send(new GetAccountCommand({}));

    // Brak uprawnienia ses:ListEmailIdentities nie może wywalić całej diagnostyki —
    // informacja o limitach jest przydatna także bez listy tożsamości.
    let identities: SesStatus['identities'];
    try {
      const list = await c.send(new ListEmailIdentitiesCommand({ PageSize: 100 }));
      identities = (list.EmailIdentities ?? []).map((i) => ({
        identity: i.IdentityName ?? '',
        type: i.IdentityType ?? '',
        verified: !!i.SendingEnabled,
      }));
    } catch (err) {
      logger.warn({ err }, 'SES: brak dostępu do listy tożsamości (ses:ListEmailIdentities)');
    }

    // Nadawca jest zweryfikowany, gdy zgadza się sam adres albo jego domena.
    const domena = cfg.from.split('@')[1]?.toLowerCase() ?? '';
    const fromVerified = identities?.some(
      (i) => i.verified && (i.identity.toLowerCase() === cfg.from.toLowerCase() || i.identity.toLowerCase() === domena),
    );

    return {
      ok: true,
      productionAccess: account.ProductionAccessEnabled,
      sendingEnabled: account.SendingEnabled,
      enforcementStatus: account.EnforcementStatus,
      max24HourSend: account.SendQuota?.Max24HourSend,
      sentLast24Hours: account.SendQuota?.SentLast24Hours,
      maxSendRate: account.SendQuota?.MaxSendRate,
      identities,
      fromVerified,
    };
  } catch (err) {
    logger.error({ err, region: cfg.region }, 'SES: nie udało się pobrać stanu konta');
    const nazwa = (err as { name?: string })?.name ?? '';
    const tresc = (err as { message?: string })?.message ?? 'Nieznany błąd';
    // Typowe pomyłki mają czytelniejsze komunikaty niż surowy tekst z SDK.
    if (nazwa === 'InvalidClientTokenId' || nazwa === 'UnrecognizedClientException') {
      return { ok: false, error: 'Nieprawidłowy Access Key ID.' };
    }
    if (nazwa === 'SignatureDoesNotMatch') {
      return { ok: false, error: 'Nieprawidłowy Secret Access Key.' };
    }
    if (nazwa === 'AccessDeniedException') {
      return { ok: false, error: 'Klucz IAM nie ma uprawnień do SES (wymagane m.in. ses:GetAccount, ses:SendEmail).' };
    }
    return { ok: false, error: `${nazwa ? `${nazwa}: ` : ''}${tresc}` };
  }
}
