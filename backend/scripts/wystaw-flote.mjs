/**
 * Opis: Wystawia flotę KGM na portalu przez API — bez dostępu do serwera i bazy.
 *
 * Pojazdy z wyceną dostają ogłoszenie i aktywną aukcję (domyślnie 14 dni,
 * postąpienie 500 zł, anti-sniping 5 min). Pojazdy bez wyceny zostają szkicami
 * do uzupełnienia ceny w panelu — aukcji bez ceny wywoławczej portal nie prowadzi.
 *
 * Skrypt NIC nie kasuje. Pojazdy o VIN-ie już obecnym na portalu są pomijane,
 * więc powtórne uruchomienie tylko uzupełnia braki.
 *
 * Użycie (domyślnie tryb podglądu — nic nie wystawia):
 *   PORTAL_URL=https://aukcje.motortest.pl \
 *   PORTAL_EMAIL=… PORTAL_PASSWORD=… \
 *   node scripts/wystaw-flote.mjs
 *
 * Wykonanie: dołóż POTWIERDZAM=TAK
 * Same ogłoszenia, bez zakładania aukcji: dołóż AUKCJE=0
 * Inny czas trwania aukcji: DNI=7
 */
import { FLOTA, zbudujOpis } from './flota-kgm.mjs';

const URL_PORTALU = (process.env.PORTAL_URL || 'http://localhost:4900').replace(/\/$/, '');
const EMAIL = process.env.PORTAL_EMAIL;
const HASLO = process.env.PORTAL_PASSWORD;
const NA_ZYWO = process.env.POTWIERDZAM === 'TAK';
const ZAKLADAJ_AUKCJE = process.env.AUKCJE !== '0';

/** Parametry nowych aukcji — jak przy pierwszym imporcie floty. */
const CZAS_TRWANIA_DNI = Number(process.env.DNI || 14);
const POSTAPIENIE = 500;
const ANTI_SNIPING_MIN = 5;

let ciasteczko = null;

async function api(sciezka, opcje = {}) {
  const naglowki = { ...(opcje.headers || {}) };
  if (ciasteczko) naglowki.cookie = ciasteczko;
  const res = await fetch(`${URL_PORTALU}/api${sciezka}`, { ...opcje, headers: naglowki });
  const sesja = (res.headers.getSetCookie?.() ?? []).find((c) => c.startsWith('portal_session='));
  if (sesja) ciasteczko = sesja.split(';')[0];
  return res;
}

async function zaloguj() {
  const res = await api('/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: HASLO }),
  });
  if (!res.ok) throw new Error(`Logowanie nieudane (${res.status}): ${(await res.text()).slice(0, 200)}`);
  const { user } = await res.json();
  if (user.role === 'DEALER') throw new Error('To konto ma rolę DEALER — wystawianie wymaga konta importera.');
  return user;
}

async function pobierzVinyNaPortalu() {
  const res = await api('/listings');
  if (!res.ok) throw new Error(`Nie udało się pobrać ogłoszeń (${res.status}).`);
  const dane = await res.json();
  const lista = Array.isArray(dane) ? dane : (dane.items ?? []);
  return new Set(lista.map((l) => l.vin));
}

/** Pojazd z zestawienia → ciało żądania POST /api/listings. */
function naOgloszenie(p) {
  return {
    status: p.wycena !== null ? 'PUBLISHED' : 'DRAFT',
    vin: p.vin,
    numerRejestracyjny: p.nrRej,
    rokProdukcji: p.rokProdukcji,
    marka: p.marka,
    model: p.model,
    wersja: p.wersja,
    dataRejestracji: `${p.dataRejestracji}T00:00:00Z`,
    przebieg: p.przebieg,
    silnikPojemnosc: p.pojemnosc ?? null,
    rodzajPaliwa: p.paliwo,
    skrzyniaRodzaj: p.skrzynia,
    naped: p.naped,
    kolorZewnetrzny: p.kolor ?? null,
    tapicerkaNazwa: p.tapicerka ?? null,
    pojemnoscBaterii: p.bateriaKwh ?? null,
    cenaBrutto: p.wycena ?? null,
    opis: zbudujOpis(p),
  };
}

async function wystawPojazd(p) {
  const res = await api('/listings', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(naOgloszenie(p)),
  });
  if (!res.ok) throw new Error(`ogłoszenie: ${res.status} ${(await res.text()).slice(0, 300)}`);
  const ogloszenie = await res.json();

  if (p.wycena === null || !ZAKLADAJ_AUKCJE) return { ogloszenie, aukcja: null };

  const teraz = new Date();
  const koniec = new Date(teraz.getTime() + CZAS_TRWANIA_DNI * 24 * 60 * 60 * 1000);
  const resA = await api('/auctions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      listingId: ogloszenie.id,
      startAt: teraz.toISOString(),
      endAt: koniec.toISOString(),
      cenaWywolawcza: p.wycena,
      minPostapienie: POSTAPIENIE,
      antiSnipingMinutes: ANTI_SNIPING_MIN,
      autostart: true,
    }),
  });
  if (!resA.ok) throw new Error(`aukcja: ${resA.status} ${(await resA.text()).slice(0, 300)}`);
  return { ogloszenie, aukcja: await resA.json() };
}

function etykieta(p) {
  return `${String(p.lp).padEnd(4)} ${(`${p.marka} ${p.model}`).padEnd(20)} ${p.vin}`;
}

async function main() {
  if (!EMAIL || !HASLO) throw new Error('Ustaw PORTAL_EMAIL i PORTAL_PASSWORD.');

  const uzytkownik = await zaloguj();
  const juzNaPortalu = await pobierzVinyNaPortalu();

  const doWystawienia = FLOTA.filter((p) => !juzNaPortalu.has(p.vin));
  const pominiete = FLOTA.filter((p) => juzNaPortalu.has(p.vin));
  const zWycena = doWystawienia.filter((p) => p.wycena !== null);
  const bezWyceny = doWystawienia.filter((p) => p.wycena === null);

  console.log('─'.repeat(72));
  console.log(`Portal: ${URL_PORTALU}   konto: ${uzytkownik.email} (${uzytkownik.role})`);
  console.log(`Flota: ${FLOTA.length} poz. | do wystawienia: ${doWystawienia.length} | już na portalu: ${pominiete.length}`);
  console.log('─'.repeat(72));

  console.log(`\nAUKCJE (${zWycena.length}) — ${CZAS_TRWANIA_DNI} dni, postąpienie ${POSTAPIENIE} zł:`);
  for (const p of zWycena) console.log(`  ${etykieta(p)}  ${p.wycena.toLocaleString('pl-PL')} zł`);

  console.log(`\nSZKICE (${bezWyceny.length}) — brak wyceny w zestawieniu:`);
  for (const p of bezWyceny) console.log(`  ${etykieta(p)}`);

  if (pominiete.length) {
    console.log(`\nPOMINIĘTE (${pominiete.length}) — VIN już na portalu:`);
    for (const p of pominiete) console.log(`  ${etykieta(p)}`);
  }

  if (!NA_ZYWO) {
    console.log('\nTRYB PODGLĄDU — nic nie zostało wystawione.');
    console.log('Aby wykonać, uruchom ponownie z: POTWIERDZAM=TAK');
    return;
  }

  console.log('\nWystawianie...');
  const bledy = [];
  let aukcji = 0, szkicow = 0;
  for (const p of doWystawienia) {
    try {
      const { aukcja } = await wystawPojazd(p);
      if (aukcja) { aukcji++; console.log(`  ✓ ${etykieta(p)}  aukcja ${aukcja.status}`); }
      else { szkicow++; console.log(`  ✓ ${etykieta(p)}  szkic`); }
    } catch (blad) {
      bledy.push({ p, blad });
      console.log(`  ✗ ${etykieta(p)}  ${blad.message}`);
    }
  }

  console.log(`\nGotowe: ${aukcji} aukcji, ${szkicow} szkiców, ${bledy.length} błędów.`);
  if (bledy.length) process.exitCode = 1;
}

main().catch((blad) => {
  console.error(blad.message || blad);
  process.exitCode = 1;
});
