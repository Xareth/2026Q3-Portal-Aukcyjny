/**
 * Opis: Kasuje z bazy WSZYSTKIE pojazdy — ogłoszenia wraz z aukcjami, ofertami,
 * zdjęciami, szkodami i załącznikami. Konta, słowniki, marki/modele, wyposażenie
 * (definicje) i branding zostają nietknięte.
 *
 * API portalu nie pozwala usunąć ogłoszenia, którego aukcja ma złożone oferty
 * (`ListingsService.remove`), dlatego czyszczenie idzie wprost po bazie.
 *
 * Operacja jest NIEODWRACALNA. Uruchomienie wymaga jawnego potwierdzenia:
 *   docker cp backend/scripts/usun-pojazdy.mjs aukcje-backend:/app/usun-pojazdy.mjs
 *   docker compose exec -e POTWIERDZAM=USUN-WSZYSTKO backend node /app/usun-pojazdy.mjs
 *
 * Bez zmiennej POTWIERDZAM skrypt działa w trybie podglądu — pokazuje, co by usunął,
 * i nie modyfikuje niczego.
 */
import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';

const prisma = new PrismaClient();

const POTWIERDZENIE = 'USUN-WSZYSTKO';
const NA_ZYWO = process.env.POTWIERDZAM === POTWIERDZENIE;

async function podsumujStan() {
  return {
    ogloszenia: await prisma.listing.count(),
    aukcje: await prisma.auction.count(),
    oferty: await prisma.bid.count(),
    zdjecia: await prisma.photo.count(),
    szkody: await prisma.listingDamage.count(),
    zalaczniki: await prisma.listingAttachment.count(),
  };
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

async function main() {
  const stan = await podsumujStan();
  console.log('Stan bazy przed czyszczeniem:');
  for (const [klucz, ile] of Object.entries(stan)) console.log(`  ${klucz}: ${ile}`);

  if (!NA_ZYWO) {
    console.log('\nTRYB PODGLĄDU — nic nie zostało usunięte.');
    console.log(`Aby wykonać, uruchom ponownie z: -e POTWIERDZAM=${POTWIERDZENIE}`);
    return;
  }

  const usunieto = await wyczyscDane();
  console.log('\nUsunięto:');
  for (const [klucz, ile] of Object.entries(usunieto)) console.log(`  ${klucz}: ${ile}`);
  console.log('\nGotowe — portal nie ma już żadnych pojazdów.');
}

main()
  .catch((blad) => {
    console.error(blad);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
