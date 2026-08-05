/**
 * Opis: Jednorazowy import floty KGM na produkcję.
 *
 * Skrypt kasuje WSZYSTKIE dotychczasowe ogłoszenia, aukcje i oferty, a następnie
 * zakłada 14 nowych ogłoszeń na podstawie zestawienia pojazdów. Pojazdy z wyceną
 * dostają aktywną aukcję (14 dni, postąpienie 500 zł), pozostałe zostają szkicami
 * do uzupełnienia ceny w panelu.
 *
 * Operacja jest NIEODWRACALNA. Uruchomienie wymaga jawnego potwierdzenia:
 *   docker cp backend/scripts/import-kgm.mjs aukcje-backend:/app/import-kgm.mjs
 *   docker compose exec -e POTWIERDZAM=USUN-WSZYSTKO backend node /app/import-kgm.mjs
 *
 * Bez zmiennej POTWIERDZAM skrypt działa w trybie podglądu — pokazuje, co by zrobił,
 * i nie modyfikuje niczego.
 */
import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { generujZdjecie, LICZBA_ZDJEC } from './placeholder-photo.mjs';

const prisma = new PrismaClient();

/**
 * Czy dogenerować zastępcze zdjęcia. Służą wyłącznie do testów galerii —
 * przed pokazaniem portalu dealerom trzeba je podmienić na prawdziwe.
 * Wyłączenie: ZDJECIA=0
 */
const ZDJECIA_ZASTEPCZE = process.env.ZDJECIA !== '0';

const POTWIERDZENIE = 'USUN-WSZYSTKO';
const NA_ZYWO = process.env.POTWIERDZAM === POTWIERDZENIE;

/** Parametry nowych aukcji. */
const CZAS_TRWANIA_DNI = 14;
const POSTAPIENIE = 500;
const ANTI_SNIPING_MIN = 5;

/**
 * Flota do wystawienia.
 *
 * `wycena` pochodzi z kolumny STANOWISKO/WYCENA i staje się ceną wywoławczą aukcji.
 * `wycena: null` = brak wyceny w zestawieniu → ogłoszenie powstaje jako szkic bez aukcji.
 * Pola oznaczone w komentarzach jako wywnioskowane nie występowały wprost w danych.
 */
const FLOTA = [
  {
    lp: 200, marka: 'KGM', model: 'Musso Grand',
    wersja: 'Sapphire 2157 Diesel AT 4WD Executive PSD PSR TAZ',
    vin: 'KPAX61EESNP191101', nrRej: 'WN1864S',
    rokProdukcji: 2022, przebieg: 47550,
    paliwo: 'Diesel', skrzynia: 'AUTOMATYCZNA', naped: 'NA_CZTERY_KOLA', pojemnosc: 2157,
    dataRejestracji: '2023-02-10', polisaDo: '2026-02-06', badanieDo: '2028-02-07',
    lokalizacja: 'MALOWNICZA', wycena: 145000,
  },
  {
    lp: 201, marka: 'KGM', model: 'Torres EVX',
    wersja: 'WIL 73 Elektryk AT 2WD E10 E17 E23 IPE',
    vin: 'KPT00A120RP004862', nrRej: 'WW097TN',
    rokProdukcji: 2024, przebieg: 15500,
    paliwo: 'Elektryczny', skrzynia: 'AUTOMATYCZNA', naped: 'PRZEDNI', pojemnosc: null,
    bateriaKwh: 73, // wywnioskowane z oznaczenia „WIL 73"
    kolor: '2BL', tapicerka: 'ADF',
    dataRejestracji: '2024-04-09', polisaDo: '2026-06-09', badanieDo: '2027-04-09',
    lokalizacja: 'MALOWNICZA', wycena: 135000,
  },
  {
    lp: 203, marka: 'KGM', model: 'Rexton',
    wersja: 'Sapphire 2157 Diesel AT 4WD Executive PSD',
    vin: 'KPT40B1ESPP093843', nrRej: 'WW592TT',
    rokProdukcji: 2023, przebieg: 15000,
    paliwo: 'Diesel', skrzynia: 'AUTOMATYCZNA', naped: 'NA_CZTERY_KOLA', pojemnosc: 2157,
    kolor: 'ACY', tapicerka: 'LBN',
    dataRejestracji: '2024-06-20', polisaDo: '2026-06-19', badanieDo: '2027-06-20',
    lokalizacja: 'MALOWNICZA od 09.04.2026', wycena: 155000,
  },
  {
    lp: 205, marka: 'KGM', model: 'Torres EVX',
    wersja: 'WIL 73 Elektryk AT 2WD E10 IPE',
    vin: 'KPT00A126RP004865', nrRej: 'WW118TN',
    rokProdukcji: 2024, przebieg: 12300,
    paliwo: 'Elektryczny', skrzynia: 'AUTOMATYCZNA', naped: 'PRZEDNI', pojemnosc: null,
    bateriaKwh: 73, // wywnioskowane z oznaczenia „WIL 73"
    kolor: 'GAO', tapicerka: 'LBH',
    dataRejestracji: '2024-10-07', polisaDo: '2026-05-09', badanieDo: '2027-05-10',
    lokalizacja: 'MALOWNICZA', wycena: 135000,
  },
  {
    lp: 207, marka: 'KGM', model: 'Actyon',
    wersja: 'WIL 1497 Benzyna AT 4WD E22 E75',
    vin: 'KPTE0A1Y9RP092305', nrRej: 'WW948TY',
    rokProdukcji: 2024, przebieg: 12386,
    paliwo: 'Benzyna', skrzynia: 'AUTOMATYCZNA', naped: 'NA_CZTERY_KOLA', pojemnosc: 1497,
    dataRejestracji: '2025-02-17', polisaDo: '2026-02-13', badanieDo: '2028-02-14',
    lokalizacja: 'MALOWNICZA', wycena: null,
  },
  {
    lp: 208, marka: 'KGM', model: 'Torres',
    wersja: 'JOY 1497 Benzyna AT 2WD',
    vin: 'KPTE0A1Y6RP093248', nrRej: 'WW397UA',
    rokProdukcji: 2024, przebieg: 14000,
    paliwo: 'Benzyna', skrzynia: 'AUTOMATYCZNA', naped: 'PRZEDNI', pojemnosc: 1497,
    dataRejestracji: '2025-03-12', polisaDo: '2026-03-11', badanieDo: '2028-03-12',
    lokalizacja: 'MALOWNICZA', wycena: 97000,
  },
  {
    lp: 213, marka: 'KGM', model: 'Korando',
    wersja: 'Adventure 1497 Benzyna AT 2WD Winter',
    vin: 'KPT60A1Y6SP109121', nrRej: 'WW709UE',
    rokProdukcji: 2025, przebieg: 11000,
    paliwo: 'Benzyna', skrzynia: 'AUTOMATYCZNA', naped: 'PRZEDNI', pojemnosc: 1497,
    kolor: 'ADE', tapicerka: 'LBH',
    dataRejestracji: '2025-06-06', polisaDo: '2026-06-05', badanieDo: '2028-06-06',
    lokalizacja: 'MALOWNICZA', wycena: 109000,
  },
  {
    lp: 216, marka: 'KGM', model: 'Korando',
    wersja: 'Adventure 1497 Benzyna AT 2WD E11',
    vin: 'KPT60A1Y3SP109187', nrRej: 'WW867UF',
    rokProdukcji: 2025, przebieg: 10500,
    paliwo: 'Benzyna', skrzynia: 'AUTOMATYCZNA', naped: 'PRZEDNI', pojemnosc: 1497,
    kolor: 'EBL', tapicerka: 'LBH',
    dataRejestracji: '2025-07-17', polisaDo: '2026-07-16', badanieDo: '2028-07-17',
    lokalizacja: 'MALOWNICZA', wycena: 109000,
  },
  {
    lp: 219, marka: 'KGM', model: 'Korando',
    wersja: 'Joy 1497 Benzyna AT 2WD',
    vin: 'KPT60A1Y6SP112939', nrRej: 'WW931UH',
    rokProdukcji: 2025, przebieg: 11000,
    paliwo: 'Benzyna', skrzynia: 'AUTOMATYCZNA', naped: 'PRZEDNI', pojemnosc: 1497,
    dataRejestracji: '2025-09-30', polisaDo: '2026-09-29', badanieDo: '2028-09-30',
    lokalizacja: 'MALOWNICZA', wycena: null,
  },
  {
    lp: 220, marka: 'KGM', model: 'Korando', wersja: 'Adventure',
    vin: 'KPT60A1Y0SP113343', nrRej: 'WW187UJ',
    rokProdukcji: 2025, // wywnioskowane z daty rejestracji — brak oznaczenia PY w zestawieniu
    przebieg: 11000,
    paliwo: 'Benzyna', skrzynia: 'AUTOMATYCZNA', naped: 'PRZEDNI', pojemnosc: null,
    kolor: 'Grand White', tapicerka: 'BLACK',
    dataRejestracji: '2025-10-06', polisaDo: '2026-10-05', badanieDo: '2028-10-06',
    lokalizacja: 'MALOWNICZA', wycena: null,
  },
  {
    lp: 221, marka: 'KGM', model: 'Korando',
    wersja: 'Joy 1497 Benzyna AT 2WD',
    vin: 'KPT60A1Y3SP113305', nrRej: 'WW189UJ',
    rokProdukcji: 2025, przebieg: 10344,
    paliwo: 'Benzyna', skrzynia: 'AUTOMATYCZNA', naped: 'PRZEDNI', pojemnosc: 1497,
    dataRejestracji: '2025-10-06', polisaDo: '2026-10-05', badanieDo: '2028-10-06',
    lokalizacja: 'MALOWNICZA', wycena: null,
  },
  {
    lp: 222, marka: 'KGM', model: 'Korando', wersja: "1.5 T-GDI MR'24 E6E",
    vin: 'KPT60A1Y8SP110786', nrRej: 'WW584UJ',
    rokProdukcji: 2024, // wywnioskowane z oznaczenia MR`24 (rocznik modelowy)
    przebieg: 3500,
    paliwo: 'Benzyna', skrzynia: 'AUTOMATYCZNA', naped: 'PRZEDNI', pojemnosc: 1497,
    kolor: 'SPACE BLACK', tapicerka: 'BROWN',
    dataRejestracji: '2025-10-23', polisaDo: '2026-10-22', badanieDo: '2026-10-23',
    lokalizacja: 'MALOWNICZA', wycena: null,
  },
  {
    lp: 223, marka: 'KGM', model: 'Korando', wersja: 'Wild 1497 Benzyna AT 4WD',
    vin: 'KPT60A1Y7SP112500', nrRej: 'WW198UL',
    rokProdukcji: 2025, // wywnioskowane z daty rejestracji
    przebieg: 15600,
    paliwo: 'Benzyna', skrzynia: 'AUTOMATYCZNA', naped: 'NA_CZTERY_KOLA', pojemnosc: 1497,
    kolor: 'LATTE BEIGE', tapicerka: 'BLACK',
    dataRejestracji: '2025-12-22', polisaDo: '2026-12-21', badanieDo: '2028-12-22',
    lokalizacja: 'MALOWNICZA od 09.04.2026 / ODEBRANY 09.01.2026', wycena: null,
  },
  {
    lp: 229, marka: 'KGM', model: 'Torres', wersja: 'Joy',
    vin: 'KPTE0A1Y6SP104447', nrRej: 'WW243UN',
    rokProdukcji: 2026, // wywnioskowane z daty rejestracji
    przebieg: 18394,
    paliwo: 'Benzyna', skrzynia: 'AUTOMATYCZNA', naped: 'PRZEDNI', pojemnosc: null,
    kolor: 'Grand White (2 Tone)', tapicerka: 'BLACK',
    dataRejestracji: '2026-02-24', polisaDo: '2027-02-23', badanieDo: '2027-03-30',
    lokalizacja: 'ODEBRANY 03.03.2026 / MALOWNICZA od 24.07.2026', wycena: null,
  },
];

/** Dane, dla których portal nie ma osobnych pól — zachowujemy je w opisie. */
function zbudujOpis(p) {
  return [
    `Pozycja zestawienia: ${p.lp}`,
    `Ważność polisy do: ${p.polisaDo}`,
    `Badanie techniczne do: ${p.badanieDo}`,
    `Lokalizacja: ${p.lokalizacja}`,
    'Status: DO SPRZEDAŻY',
  ].join('\n');
}

async function wyczyscDane() {
  // Kolejność ważna: awardedBidId trzyma referencję na Bid, więc zwalniamy ją najpierw.
  await prisma.auction.updateMany({ data: { awardedBidId: null, awardedById: null, awardedAt: null } });

  const aukcje = await prisma.auction.findMany({ select: { id: true } });
  const idAukcji = aukcje.map((a) => a.id);

  const usunieto = {
    oferty: (await prisma.bid.deleteMany({})).count,
    zdarzenia: (await prisma.auctionEvent.deleteMany({})).count,
    powiadomienia: idAukcji.length
      ? (await prisma.notification.deleteMany({ where: { auctionId: { in: idAukcji } } })).count
      : 0,
    aukcje: (await prisma.auction.deleteMany({})).count,
    zdjeciaSzkod: (await prisma.damagePhoto.deleteMany({})).count,
    szkody: (await prisma.listingDamage.deleteMany({})).count,
    zdjecia: (await prisma.photo.deleteMany({})).count,
    zalaczniki: (await prisma.listingAttachment.deleteMany({})).count,
    wyposazenie: (await prisma.listingEquipment.deleteMany({})).count,
    ogloszenia: (await prisma.listing.deleteMany({})).count,
  };

  // Pliki osieroconych galerii. Branding (logo/favicon) zostaje nietknięty.
  const uploads = path.join(process.env.STORAGE_DIR || '/app/storage', 'uploads');
  for (const katalog of ['listings', 'damages', 'attachments']) {
    const sciezka = path.join(uploads, katalog);
    if (fs.existsSync(sciezka)) fs.rmSync(sciezka, { recursive: true, force: true });
  }

  return usunieto;
}

/**
 * Tworzy zastępcze zdjęcia ogłoszenia: pliki na dysku + rekordy Photo.
 * Nazwy plików są losowymi UUID-ami, tak samo jak przy zwykłym uploadzie.
 */
async function dodajZdjecia(ogloszenie, pojazd, odcien) {
  const katalog = path.join(process.env.STORAGE_DIR || '/app/storage', 'uploads', 'listings', ogloszenie.id);
  fs.mkdirSync(katalog, { recursive: true });

  for (let i = 0; i < LICZBA_ZDJEC; i++) {
    const png = generujZdjecie({
      tytul: `${pojazd.marka} ${pojazd.model}`,
      podtytul: pojazd.nrRej,
      indeks: i,
      odcien,
    });
    const nazwa = `${randomUUID()}.png`;
    fs.writeFileSync(path.join(katalog, nazwa), png);

    await prisma.photo.create({
      data: {
        listingId: ogloszenie.id,
        filename: nazwa,
        url: `/uploads/listings/${ogloszenie.id}/${nazwa}`,
        mimeType: 'image/png',
        size: png.length,
        order: i,
        isMain: i === 0,
      },
    });
  }
}

async function utworzFlote(autorId) {
  const teraz = new Date();
  const koniec = new Date(teraz.getTime() + CZAS_TRWANIA_DNI * 24 * 60 * 60 * 1000);
  const wynik = { aukcje: [], szkice: [], zdjecia: 0 };

  for (const [nr, p] of FLOTA.entries()) {
    const naSprzedaz = p.wycena !== null;

    const ogloszenie = await prisma.listing.create({
      data: {
        status: naSprzedaz ? 'PUBLISHED' : 'DRAFT',
        vin: p.vin,
        numerRejestracyjny: p.nrRej,
        rokProdukcji: p.rokProdukcji,
        marka: p.marka,
        model: p.model,
        wersja: p.wersja,
        dataRejestracji: new Date(`${p.dataRejestracji}T00:00:00Z`),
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
        createdById: autorId,
      },
    });

    if (ZDJECIA_ZASTEPCZE) {
      // Odcień rozłożony po kole barw — każde auto ma inną kolorystykę kadrów.
      await dodajZdjecia(ogloszenie, p, Math.round((nr * 360) / FLOTA.length));
      wynik.zdjecia += LICZBA_ZDJEC;
    }

    if (naSprzedaz) {
      await prisma.auction.create({
        data: {
          listingId: ogloszenie.id,
          status: 'ACTIVE',
          startAt: teraz,
          endAt: koniec,
          cenaWywolawcza: p.wycena,
          minPostapienie: POSTAPIENIE,
          antiSnipingMinutes: ANTI_SNIPING_MIN,
        },
      });
      wynik.aukcje.push(`${p.lp} ${p.marka} ${p.model} — ${p.wycena.toLocaleString('pl-PL')} zł`);
    } else {
      wynik.szkice.push(`${p.lp} ${p.marka} ${p.model} — brak wyceny`);
    }
  }

  return wynik;
}

async function main() {
  const zWycena = FLOTA.filter((p) => p.wycena !== null);
  const bezWyceny = FLOTA.filter((p) => p.wycena === null);

  console.log('─'.repeat(64));
  console.log(`Pojazdów w zestawieniu:      ${FLOTA.length}`);
  console.log(`Do wystawienia na aukcję:    ${zWycena.length}`);
  console.log(`Do utworzenia jako szkice:   ${bezWyceny.length}`);
  console.log(`Czas trwania aukcji:         ${CZAS_TRWANIA_DNI} dni`);
  console.log(`Postąpienie:                 ${POSTAPIENIE} zł`);
  console.log(`Zdjęcia zastępcze:           ${ZDJECIA_ZASTEPCZE ? `TAK (${LICZBA_ZDJEC} na pojazd)` : 'nie'}`);
  console.log('─'.repeat(64));

  const stan = {
    ogloszenia: await prisma.listing.count(),
    aukcje: await prisma.auction.count(),
    oferty: await prisma.bid.count(),
  };
  console.log(`Obecnie w bazie: ogłoszeń ${stan.ogloszenia}, aukcji ${stan.aukcje}, ofert ${stan.oferty}`);

  if (!NA_ZYWO) {
    console.log('');
    console.log('TRYB PODGLĄDU — nic nie zostało zmienione.');
    console.log(`Aby wykonać, uruchom ponownie z: -e POTWIERDZAM=${POTWIERDZENIE}`);
    return;
  }

  const autor = await prisma.user.findFirst({
    where: { role: { in: ['ADMIN', 'IMPORTER_EDITOR'] }, isActive: true },
    orderBy: { createdAt: 'asc' },
  });
  if (!autor) throw new Error('Brak aktywnego konta importera/administratora — nie ma kogo przypisać jako autora ogłoszeń.');

  console.log('');
  console.log('Kasowanie dotychczasowych danych…');
  const usunieto = await wyczyscDane();
  for (const [co, ile] of Object.entries(usunieto)) console.log(`  ${co.padEnd(16)} ${ile}`);

  console.log('');
  console.log(`Tworzenie floty (autor: ${autor.fullName})…`);
  const wynik = await utworzFlote(autor.id);

  console.log('');
  console.log(`AKTYWNE AUKCJE (${wynik.aukcje.length}) — koniec za ${CZAS_TRWANIA_DNI} dni:`);
  wynik.aukcje.forEach((w) => console.log(`  ${w}`));
  console.log('');
  console.log(`SZKICE DO UZUPEŁNIENIA CENY (${wynik.szkice.length}):`);
  wynik.szkice.forEach((w) => console.log(`  ${w}`));
  if (wynik.zdjecia) {
    console.log('');
    console.log(`Wygenerowano ${wynik.zdjecia} zastępczych zdjęć (${LICZBA_ZDJEC} na pojazd).`);
    console.log('UWAGA: to grafiki testowe z napisem „PODGLĄD" — podmień je na prawdziwe');
    console.log('zdjęcia przed udostępnieniem portalu dealerom.');
  }
  console.log('');
  console.log('Gotowe.');
}

main()
  .catch((e) => {
    console.error('BŁĄD:', e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
