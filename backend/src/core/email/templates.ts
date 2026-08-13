/**
 * Opis: Szablony e-maili (HTML + tekst) dla zaproszeń, resetu hasła i powiadomień.
 */
function frontendUrl(): string {
  return (process.env.FRONTEND_URL || 'http://localhost:4901').replace(/\/$/, '');
}

function layout(title: string, bodyHtml: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#1c1c1e">
  <div style="max-width:560px;margin:24px auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e5e7">
    <div style="background:#0a84ff;padding:18px 24px;color:#fff;font-size:18px;font-weight:bold">🚗 Portal Aukcyjny</div>
    <div style="padding:24px">
      <h2 style="margin:0 0 12px;font-size:18px">${title}</h2>
      ${bodyHtml}
    </div>
    <div style="padding:16px 24px;color:#8e8e93;font-size:12px;border-top:1px solid #e5e5e7">
      Wiadomość automatyczna z portalu aukcyjnego. Prosimy nie odpowiadać.
    </div>
  </div></body></html>`;
}

function button(href: string, label: string): string {
  return `<a href="${href}" style="display:inline-block;background:#0a84ff;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold;margin:8px 0">${label}</a>`;
}

export function inviteEmail(fullName: string, token: string) {
  const link = `${frontendUrl()}/ustaw-haslo?token=${token}`;
  return {
    subject: 'Zaproszenie do portalu aukcyjnego — ustaw hasło',
    html: layout(
      `Witaj, ${fullName}!`,
      `<p>Utworzono dla Ciebie konto w portalu aukcyjnym. Aby dokończyć rejestrację, ustaw swoje hasło:</p>
       ${button(link, 'Ustaw hasło')}
       <p style="color:#8e8e93;font-size:13px">Link wygasa za 7 dni. Jeśli przycisk nie działa, skopiuj adres:<br>${link}</p>`,
    ),
    text: `Witaj, ${fullName}! Utworzono dla Ciebie konto w portalu aukcyjnym. Ustaw hasło: ${link} (link ważny 7 dni).`,
  };
}

export function resetEmail(fullName: string, token: string) {
  const link = `${frontendUrl()}/ustaw-haslo?token=${token}`;
  return {
    subject: 'Reset hasła — portal aukcyjny',
    html: layout(
      'Reset hasła',
      `<p>Cześć ${fullName}, otrzymaliśmy prośbę o reset hasła do Twojego konta.</p>
       ${button(link, 'Ustaw nowe hasło')}
       <p style="color:#8e8e93;font-size:13px">Link wygasa za 2 godziny. Jeśli to nie Ty — zignoruj tę wiadomość.</p>`,
    ),
    text: `Reset hasła: ${link} (link ważny 2 godziny). Jeśli to nie Ty — zignoruj.`,
  };
}

export function outbidEmail(fullName: string, vehicle: string, currentHighest: number, auctionId: string) {
  const link = `${frontendUrl()}/dealer/aukcje/${auctionId}`;
  return {
    subject: `Zostałeś przebity — ${vehicle}`,
    html: layout(
      'Twoja oferta została przebita',
      `<p>Cześć ${fullName}, ktoś złożył wyższą ofertę na <b>${vehicle}</b>.</p>
       <p>Aktualnie najwyższa oferta: <b>${currentHighest.toLocaleString('pl-PL')} zł brutto</b>.</p>
       ${button(link, 'Wróć do aukcji i podbij')}`,
    ),
    text: `Zostałeś przebity na ${vehicle}. Najwyższa oferta: ${currentHighest.toLocaleString('pl-PL')} zł. ${link}`,
  };
}

export function auctionEndedLeaderEmail(fullName: string, vehicle: string, myBid: number, auctionId: string) {
  const link = `${frontendUrl()}/dealer/aukcje/${auctionId}`;
  return {
    subject: `Aukcja zakończona — prowadzisz: ${vehicle}`,
    html: layout(
      'Aukcja zakończona — masz najwyższą ofertę',
      `<p>Cześć ${fullName}, aukcja pojazdu <b>${vehicle}</b> dobiegła końca, a Twoja oferta
       (<b>${myBid.toLocaleString('pl-PL')} zł brutto</b>) jest najwyższa.</p>
       <p>Importer podejmie teraz decyzję o wyborze zwycięzcy — poinformujemy Cię o wyniku.</p>
       ${button(link, 'Zobacz aukcję')}`,
    ),
    text: `Aukcja ${vehicle} zakończona, prowadzisz z ofertą ${myBid.toLocaleString('pl-PL')} zł. Czekaj na decyzję importera. ${link}`,
  };
}

export function wonEmail(fullName: string, vehicle: string, amount: number, auctionId: string) {
  const link = `${frontendUrl()}/dealer/aukcje/${auctionId}`;
  return {
    subject: `Wygrałeś aukcję — ${vehicle}`,
    html: layout(
      '🏆 Gratulacje — wygrałeś aukcję!',
      `<p>Cześć ${fullName}, Twoja oferta <b>${amount.toLocaleString('pl-PL')} zł brutto</b> na
       <b>${vehicle}</b> została wybrana przez importera.</p>
       <p>Importer skontaktuje się z Tobą w sprawie finalizacji transakcji.</p>
       ${button(link, 'Zobacz szczegóły')}`,
    ),
    text: `Wygrałeś aukcję ${vehicle} ofertą ${amount.toLocaleString('pl-PL')} zł. Importer skontaktuje się w sprawie finalizacji. ${link}`,
  };
}

/**
 * Do dealera z grupy docelowej — ruszyła nowa aukcja.
 *
 * Wysyłane tylko do dealerów, którzy tę aukcję faktycznie widzą (zob. targeting.ts),
 * więc link w mailu zawsze prowadzi do czegoś, co adresat może otworzyć.
 */
export function nowaAukcjaEmail(
  fullName: string,
  vehicle: string,
  auctionId: string,
  opts: { cenaWywolawcza: number | null; endAt: Date | null },
) {
  const link = `${frontendUrl()}/dealer/aukcje/${auctionId}`;
  const cena = opts.cenaWywolawcza != null
    ? `<p>Cena wywoławcza: <b>${opts.cenaWywolawcza.toLocaleString('pl-PL')} zł brutto</b>.</p>`
    : '';
  const koniec = opts.endAt
    ? `<p>Licytacja trwa do <b>${opts.endAt.toLocaleString('pl-PL')}</b>.</p>`
    : '';
  return {
    subject: `Nowa aukcja — ${vehicle}`,
    html: layout(
      'Nowa aukcja w Twoich markach',
      `<p>Cześć ${fullName}, wystawiliśmy pojazd <b>${vehicle}</b>.</p>
       ${cena}${koniec}
       ${button(link, 'Zobacz aukcję i licytuj')}`,
    ),
    text: `Nowa aukcja: ${vehicle}.${
      opts.cenaWywolawcza != null ? ` Cena wywoławcza: ${opts.cenaWywolawcza.toLocaleString('pl-PL')} zł.` : ''
    }${opts.endAt ? ` Do ${opts.endAt.toLocaleString('pl-PL')}.` : ''} ${link}`,
  };
}

/** Pozycja raportu o planowanych aukcjach. */
export interface PozycjaZapowiedzi {
  vehicle: string;
  rokProdukcji: number | null;
  przebieg: number | null;
  plannedAt: Date | null;
  cenaWywolawcza: number | null;
}

/** Odstęp do planowanej daty słowami — „za 2 miesiące", „za 3 tygodnie". */
function zaIle(plannedAt: Date | null, now: Date): string {
  if (!plannedAt) return 'termin do potwierdzenia';
  const dni = Math.round((plannedAt.getTime() - now.getTime()) / 86_400_000);
  if (dni <= 0) return 'lada dzień';
  if (dni === 1) return 'jutro';
  if (dni < 14) return `za ${dni} dni`;
  if (dni < 60) {
    const tygodnie = Math.round(dni / 7);
    return `za ${tygodnie} ${tygodnie === 1 ? 'tydzień' : 'tygodnie'}`;
  }
  const miesiace = Math.round(dni / 30);
  return `za ${miesiace} ${miesiace === 1 ? 'miesiąc' : miesiace < 5 ? 'miesiące' : 'miesięcy'}`;
}

/**
 * Do dealera — zapowiedź planowanych aukcji („planowana aukcja za 2 miesiące").
 *
 * Jeden e-mail obejmuje wszystkie pozycje z danej wysyłki, żeby dealer dostał
 * jedną wiadomość zamiast osobnej na każdy pojazd.
 */
export function zapowiedzAukcjiEmail(fullName: string, pozycje: PozycjaZapowiedzi[], now = new Date()) {
  const link = `${frontendUrl()}/dealer/zapowiedzi`;
  const wiersze = pozycje
    .map((p) => {
      const szczegoly = [
        p.rokProdukcji ? `rocznik ${p.rokProdukcji}` : null,
        p.przebieg != null ? `${p.przebieg.toLocaleString('pl-PL')} km` : null,
        p.cenaWywolawcza != null ? `cena wywoławcza ok. ${p.cenaWywolawcza.toLocaleString('pl-PL')} zł` : null,
      ]
        .filter(Boolean)
        .join(' · ');
      const termin = p.plannedAt
        ? `${p.plannedAt.toLocaleDateString('pl-PL')} (${zaIle(p.plannedAt, now)})`
        : 'termin do potwierdzenia';
      return `<tr>
        <td style="padding:8px 10px;border-bottom:1px solid #e5e5e7">
          <b>${p.vehicle}</b>
          ${szczegoly ? `<div style="color:#8e8e93;font-size:13px">${szczegoly}</div>` : ''}
        </td>
        <td style="padding:8px 10px;border-bottom:1px solid #e5e5e7;white-space:nowrap">${termin}</td>
      </tr>`;
    })
    .join('');

  const liczba = pozycje.length;
  const naglowek = liczba === 1 ? 'Planowana aukcja' : `Planowane aukcje (${liczba})`;

  return {
    subject: liczba === 1
      ? `Zapowiedź aukcji — ${pozycje[0].vehicle}`
      : `Zapowiedź aukcji — ${liczba} pojazdów`,
    html: layout(
      naglowek,
      `<p>Cześć ${fullName}, poniżej pojazdy, które planujemy wystawić na aukcję.
       To zapowiedź — licytacja jeszcze się nie zaczęła.</p>
       <table style="border-collapse:collapse;width:100%;margin:8px 0">${wiersze}</table>
       ${button(link, 'Zobacz zapowiedzi')}
       <p style="color:#8e8e93;font-size:13px">Terminy są orientacyjne i mogą się zmienić.
       O starcie licytacji powiadomimy osobno.</p>`,
    ),
    text:
      `Planowane aukcje:\n` +
      pozycje
        .map((p) => `- ${p.vehicle} — ${p.plannedAt ? `${p.plannedAt.toLocaleDateString('pl-PL')} (${zaIle(p.plannedAt, now)})` : 'termin do potwierdzenia'}`)
        .join('\n') +
      `\n\n${link}`,
  };
}

/** Do administratora — nowy wniosek o rejestrację dealera. */
export function registrationRequestAdminEmail(req: {
  fullName: string; email: string; companyName?: string | null; nip?: string | null; phone?: string | null; message?: string | null;
}) {
  const link = `${frontendUrl()}/importer/uzytkownicy`;
  const rows = [
    ['Imię i nazwisko', req.fullName],
    ['E-mail', req.email],
    ['Firma', req.companyName || '—'],
    ['NIP', req.nip || '—'],
    ['Telefon', req.phone || '—'],
    ['Wiadomość', req.message || '—'],
  ]
    .map(([k, v]) => `<tr><td style="padding:4px 10px;color:#8e8e93">${k}</td><td style="padding:4px 10px"><b>${v}</b></td></tr>`)
    .join('');
  return {
    subject: `Nowy wniosek o rejestrację — ${req.fullName}`,
    html: layout(
      'Nowy wniosek o rejestrację dealera',
      `<p>Wpłynął nowy wniosek o rejestrację w portalu aukcyjnym:</p>
       <table style="border-collapse:collapse;margin:8px 0">${rows}</table>
       <p>Zaloguj się do panelu, aby zaakceptować lub odrzucić wniosek.</p>
       ${button(link, 'Przejdź do użytkowników')}`,
    ),
    text: `Nowy wniosek o rejestrację: ${req.fullName} (${req.email}), firma: ${req.companyName || '—'}, NIP: ${req.nip || '—'}, tel: ${req.phone || '—'}. Panel: ${link}`,
  };
}

/** Do wnioskującego — wniosek odrzucony. */
export function registrationRejectedEmail(fullName: string, note?: string | null) {
  return {
    subject: 'Wniosek o rejestrację — decyzja',
    html: layout(
      'Wniosek o rejestrację',
      `<p>Cześć ${fullName}, dziękujemy za zainteresowanie portalem aukcyjnym.</p>
       <p>Niestety Twój wniosek o rejestrację nie został zaakceptowany.</p>
       ${note ? `<p style="color:#8e8e93">Uwaga: ${note}</p>` : ''}
       <p>W razie pytań skontaktuj się z nami.</p>`,
    ),
    text: `Cześć ${fullName}, Twój wniosek o rejestrację nie został zaakceptowany.${note ? ' Uwaga: ' + note : ''}`,
  };
}
