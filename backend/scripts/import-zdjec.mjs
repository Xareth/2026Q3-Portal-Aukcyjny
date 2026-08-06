/**
 * Opis: Wgrywa zdjęcia pojazdów do ogłoszeń przez API portalu.
 *
 * Pliki nazwane są `{prefiks}.{TYP}.{czas}.jpg`, gdzie prefiks identyfikuje pojazd.
 * Skrypt grupuje je po prefiksie i przypisuje do ogłoszenia, którego identyfikator
 * zaczyna się tym samym ciągiem.
 *
 * ZDJĘCIA VIN SĄ POMIJANE — pokazują tabliczkę znamionową z numerem VIN, a portal
 * celowo maskuje ten numer dealerom do czasu wygrania aukcji.
 *
 * Użycie (domyślnie tryb podglądu — nic nie wgrywa):
 *   PORTAL_URL=https://aukcje.motortest.pl \
 *   PORTAL_EMAIL=… PORTAL_PASSWORD=… \
 *   ZDJECIA_DIR=/ścieżka/do/zdjecia \
 *   node scripts/import-zdjec.mjs
 *
 * Wykonanie: dołóż POTWIERDZAM=TAK
 * Dopisanie do ogłoszeń, które już mają zdjęcia: dołóż NADPISZ=TAK
 */
import fs from 'fs';
import path from 'path';

const URL_PORTALU = (process.env.PORTAL_URL || 'http://localhost:4900').replace(/\/$/, '');
const EMAIL = process.env.PORTAL_EMAIL;
const HASLO = process.env.PORTAL_PASSWORD;
const KATALOG = process.env.ZDJECIA_DIR;
const NA_ZYWO = process.env.POTWIERDZAM === 'TAK';
const DOPISUJ = process.env.NADPISZ === 'TAK';

/** Typy zdjęć pomijane — ujawniają numer VIN. */
const POMIJANE = ['VIN'];

/** Kolejność wyświetlania; pierwsze zdjęcie zostaje główne. */
const KOLEJNOSC = ['MAIN', '2', '3', '4', '5', 'WNĘTRZA', 'WNĘTRZE', 'LICZNIK', 'PP', 'PT', 'LT', 'DODATKOWE1'];

function typZdjecia(nazwa) {
  // np. „0a4a18e4.ZDJĘCIE_MAIN.114759.jpg" → MAIN, „…ZDJĘCIE3…" → 3, „…ZDJĘCIE WNĘTRZA…" → WNĘTRZA
  const m = /^[^.]+\.ZDJĘCIE[_ ]?(.*?)\.\d+\.[a-z]+$/i.exec(nazwa);
  return (m?.[1] || 'MAIN').toUpperCase();
}

function pozycja(typ) {
  const i = KOLEJNOSC.indexOf(typ);
  return i === -1 ? KOLEJNOSC.length : i;
}

/** Grupuje pliki po prefiksie pojazdu, odsiewając zdjęcia pomijane. */
function zgrupujPliki(katalog) {
  const wszystkie = fs.readdirSync(katalog).filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f));
  const grupy = new Map();
  let pominietych = 0;

  for (const nazwa of wszystkie) {
    const typ = typZdjecia(nazwa);
    if (POMIJANE.includes(typ)) { pominietych++; continue; }
    const prefiks = nazwa.split('.')[0];
    if (!grupy.has(prefiks)) grupy.set(prefiks, []);
    grupy.get(prefiks).push({ nazwa, typ });
  }
  for (const lista of grupy.values()) lista.sort((a, b) => pozycja(a.typ) - pozycja(b.typ));
  return { grupy, pominietych, wszystkich: wszystkie.length };
}

// ── Komunikacja z API ───────────────────────────────────────────────────────

let ciasteczko = '';

async function api(sciezka, opcje = {}) {
  const res = await fetch(`${URL_PORTALU}/api${sciezka}`, {
    ...opcje,
    headers: { ...(opcje.headers || {}), ...(ciasteczko ? { cookie: ciasteczko } : {}) },
  });
  const setCookie = res.headers.getSetCookie?.() ?? [];
  const sesja = setCookie.find((c) => c.startsWith('portal_session='));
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
  if (user.role === 'DEALER') throw new Error('To konto ma rolę DEALER — wgrywanie zdjęć wymaga konta importera.');
  return user;
}

async function pobierzOgloszenia() {
  const res = await api('/listings');
  if (!res.ok) throw new Error(`Nie udało się pobrać ogłoszeń (${res.status}).`);
  const dane = await res.json();
  return Array.isArray(dane) ? dane : (dane.items ?? []);
}

async function wgrajZdjecia(listingId, katalog, pliki) {
  const form = new FormData();
  for (const { nazwa } of pliki) {
    const bufor = fs.readFileSync(path.join(katalog, nazwa));
    form.append('files', new Blob([bufor], { type: 'image/jpeg' }), nazwa);
  }
  const res = await api(`/listings/${listingId}/photos`, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

// ── Główny przebieg ─────────────────────────────────────────────────────────

async function main() {
  if (!EMAIL || !HASLO) throw new Error('Ustaw PORTAL_EMAIL i PORTAL_PASSWORD.');
  if (!KATALOG) throw new Error('Ustaw ZDJECIA_DIR — katalog ze zdjęciami.');
  if (!fs.existsSync(KATALOG)) throw new Error(`Katalog nie istnieje: ${KATALOG}`);

  const { grupy, pominietych, wszystkich } = zgrupujPliki(KATALOG);
  console.log('─'.repeat(70));
  console.log(`Portal:              ${URL_PORTALU}`);
  console.log(`Plików w katalogu:   ${wszystkich}`);
  console.log(`Pominiętych (VIN):   ${pominietych}`);
  console.log(`Pojazdów:            ${grupy.size}`);
  console.log(`Zdjęć do wgrania:    ${[...grupy.values()].reduce((s, l) => s + l.length, 0)}`);
  console.log('─'.repeat(70));

  const user = await zaloguj();
  console.log(`Zalogowano: ${user.fullName} (${user.role})`);

  const ogloszenia = await pobierzOgloszenia();
  console.log(`Ogłoszeń w portalu: ${ogloszenia.length}`);

  // Dopasowanie po prefiksie identyfikatora ogłoszenia
  const dopasowane = [];
  const bezDopasowania = [];
  for (const [prefiks, pliki] of grupy) {
    const trafienia = ogloszenia.filter((l) => l.id.toLowerCase().startsWith(prefiks.toLowerCase()));
    if (trafienia.length === 1) dopasowane.push({ prefiks, pliki, listing: trafienia[0] });
    else bezDopasowania.push({ prefiks, pliki, powod: trafienia.length ? 'wiele trafień' : 'brak ogłoszenia' });
  }

  console.log('');
  console.log(`Dopasowanych po identyfikatorze: ${dopasowane.length} / ${grupy.size}`);
  if (bezDopasowania.length) {
    console.log(`Bez dopasowania: ${bezDopasowania.length}`);
    bezDopasowania.slice(0, 8).forEach((b) => console.log(`   ${b.prefiks} — ${b.powod} (${b.pliki.length} zdjęć)`));
    if (bezDopasowania.length > 8) console.log(`   … i ${bezDopasowania.length - 8} więcej`);
  }

  if (!dopasowane.length) {
    console.log('');
    console.log('Żaden prefiks pliku nie odpowiada identyfikatorowi ogłoszenia.');
    console.log('Prefiksy pochodzą więc z innego systemu — potrzebne jest jawne przypisanie');
    console.log('pojazd → ogłoszenie. Przekaż mapowanie, a skrypt zostanie o nie rozszerzony.');
    return;
  }

  console.log('');
  for (const d of dopasowane) {
    const maZdjecia = (d.listing.photos?.length ?? d.listing._count?.photos ?? 0) > 0;
    const pomin = maZdjecia && !DOPISUJ;
    const etykieta = `${d.listing.marka} ${d.listing.model}`.slice(0, 32).padEnd(32);
    console.log(`  ${d.prefiks}  ${etykieta} ${String(d.pliki.length).padStart(2)} zdjęć${pomin ? '  → pomijam (ma już zdjęcia)' : ''}`);
  }

  if (!NA_ZYWO) {
    console.log('');
    console.log('TRYB PODGLĄDU — nic nie wgrano. Aby wykonać, uruchom ponownie z POTWIERDZAM=TAK');
    return;
  }

  console.log('');
  let wgrane = 0;
  let bledy = 0;
  for (const d of dopasowane) {
    const maZdjecia = (d.listing.photos?.length ?? d.listing._count?.photos ?? 0) > 0;
    if (maZdjecia && !DOPISUJ) continue;
    try {
      await wgrajZdjecia(d.listing.id, KATALOG, d.pliki);
      wgrane += d.pliki.length;
      console.log(`  ✓ ${d.listing.marka} ${d.listing.model} — ${d.pliki.length} zdjęć`);
    } catch (e) {
      bledy++;
      console.log(`  ✗ ${d.listing.marka} ${d.listing.model} — ${e.message}`);
    }
  }
  console.log('');
  console.log(`Wgrano ${wgrane} zdjęć. Błędów: ${bledy}.`);
  console.log('Zdjęcia VIN celowo pominięte — ujawniałyby numer maskowany dealerom.');
}

main().catch((e) => {
  console.error('BŁĄD:', e.message);
  process.exitCode = 1;
});
