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
import { FLOTA, zbudujOpis } from './flota-kgm.mjs';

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
