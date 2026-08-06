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
 * Zastąpienie istniejących zdjęć (kasuje stare): dołóż ZASTAP=TAK
 *
 * Gdy prefiksy plików nie odpowiadają identyfikatorom ogłoszeń, można rozdać
 * zestawy po kolei — bez związku z konkretnym pojazdem: LOSOWO=TAK.
 * Wskazane ogłoszenia lub aukcje można pominąć: POMIN=prefiks1,prefiks2
 */
import fs from 'fs';
import path from 'path';

const URL_PORTALU = (process.env.PORTAL_URL || 'http://localhost:4900').replace(/\/$/, '');
const EMAIL = process.env.PORTAL_EMAIL;
const HASLO = process.env.PORTAL_PASSWORD;
const KATALOG = process.env.ZDJECIA_DIR;
const NA_ZYWO = process.env.POTWIERDZAM === 'TAK';
const DOPISUJ = process.env.NADPISZ === 'TAK';
const ZASTAP = process.env.ZASTAP === 'TAK';
const LOSOWO = process.env.LOSOWO === 'TAK';
/** Prefiksy identyfikatorów ogłoszeń/aukcji, których nie ruszamy. */
const POMIN = (process.env.POMIN || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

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

async function usunZdjecia(listingId) {
  const res = await api(`/listings/${listingId}/photos`);
  if (!res.ok) return 0;
  const zdjecia = await res.json();
  for (const z of zdjecia) await api(`/photos/${z.id}`, { method: 'DELETE' });
  return zdjecia.length;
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

  if (!dopasowane.length && !LOSOWO) {
    console.log('');
    console.log('Żaden prefiks pliku nie odpowiada identyfikatorowi ogłoszenia.');
    console.log('Prefiksy pochodzą więc z innego systemu — potrzebne jest jawne przypisanie');
    console.log('pojazd → ogłoszenie. Przekaż mapowanie albo uruchom z LOSOWO=TAK,');
    console.log('żeby rozdać zestawy zdjęć po kolei, bez związku z konkretnym pojazdem.');
    return;
  }

  if (LOSOWO) {
    // Rozdanie „na ślepo": zestaw N trafia do ogłoszenia N. Zdjęcia NIE przedstawiają
    // wtedy pojazdu z ogłoszenia — to materiał poglądowy do testów interfejsu.
    // POMIN dopasowuje się i do identyfikatora ogłoszenia, i do identyfikatora jego
    // aukcji — w interfejsie widoczny jest zwykle ten drugi (jest w adresie strony).
    const pomijany = (l) => POMIN.some((p) =>
      l.id.toLowerCase().startsWith(p) || (l.auction?.id ?? '').toLowerCase().startsWith(p));
    const pominiete = ogloszenia.filter(pomijany);
    const cele = ogloszenia.filter((l) => !pomijany(l));
    const zestawy = [...grupy.entries()];
    dopasowane.length = 0;
    for (let i = 0; i < Math.min(cele.length, zestawy.length); i++) {
      dopasowane.push({ prefiks: zestawy[i][0], pliki: zestawy[i][1], listing: cele[i] });
    }
    console.log('');
    console.log(`TRYB LOSOWY — zestawy rozdane po kolei: ${dopasowane.length}`);
    if (pominiete.length) {
      console.log(`Pominięte na życzenie (POMIN): ${pominiete.map((l) => `${l.marka} ${l.model} [${l.id.slice(0, 8)}]`).join(', ')}`);
    }
    if (zestawy.length > cele.length) {
      console.log(`Niewykorzystanych zestawów zdjęć: ${zestawy.length - cele.length}`);
    }
    console.log('UWAGA: zdjęcia nie przedstawiają pojazdów z ogłoszeń — to materiał poglądowy.');
  }

  console.log('');
  for (const d of dopasowane) {
    const maZdjecia = (d.listing.photos?.length ?? d.listing._count?.photos ?? 0) > 0;
    const pomin = maZdjecia && !DOPISUJ && !ZASTAP;
    const etykieta = `${d.listing.marka} ${d.listing.model}`.slice(0, 32).padEnd(32);
    const uwaga = pomin ? '  → pomijam (ma już zdjęcia)' : (maZdjecia && ZASTAP ? '  → zastąpi istniejące' : '');
    console.log(`  ${d.prefiks}  ${etykieta} ${String(d.pliki.length).padStart(2)} zdjęć${uwaga}`);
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
    if (maZdjecia && !DOPISUJ && !ZASTAP) continue;
    try {
      if (maZdjecia && ZASTAP) await usunZdjecia(d.listing.id);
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
