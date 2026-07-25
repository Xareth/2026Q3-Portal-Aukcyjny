/**
 * Opis: Seed bazy — słownik wyposażenia, konta demo (admin/importer/dealerzy),
 * przykładowe ogłoszenie z aktywną aukcją.
 * Uruchomienie: npm run prisma:seed
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { EQUIPMENT_DICTIONARY, TYPE_MAP } from '../src/core/data/equipment-dictionary.js';

const prisma = new PrismaClient();

async function hash(pw: string) {
  return bcrypt.hash(pw, 12);
}

async function seedDictionary() {
  console.log('→ Słownik wyposażenia...');
  for (let g = 0; g < EQUIPMENT_DICTIONARY.length; g++) {
    const group = EQUIPMENT_DICTIONARY[g];
    const savedGroup = await prisma.equipmentGroup.upsert({
      where: { code: group.code },
      update: { name: group.name, order: g },
      create: { code: group.code, name: group.name, order: g },
    });

    for (let f = 0; f < group.fields.length; f++) {
      const [code, name, type, options] = group.fields[f];
      await prisma.equipmentField.upsert({
        where: { code },
        update: { name, type: TYPE_MAP[type] as any, options: options ?? [], order: f, groupId: savedGroup.id },
        create: {
          code,
          name,
          type: TYPE_MAP[type] as any,
          options: options ?? [],
          order: f,
          groupId: savedGroup.id,
        },
      });
    }
  }
  const groups = await prisma.equipmentGroup.count();
  const fields = await prisma.equipmentField.count();
  console.log(`   ✓ ${groups} grup, ${fields} pól`);
}

async function seedUsers() {
  console.log('→ Konta demo...');
  const admin = await prisma.user.upsert({
    where: { email: 'admin@portal.local' },
    update: {},
    create: { email: 'admin@portal.local', password: await hash('admin123'), fullName: 'Administrator', role: 'ADMIN' },
  });
  await prisma.user.upsert({
    where: { email: 'importer@portal.local' },
    update: {},
    create: { email: 'importer@portal.local', password: await hash('importer123'), fullName: 'Anna Wystawiająca', role: 'IMPORTER_EDITOR' },
  });
  await prisma.user.upsert({
    where: { email: 'dealer1@portal.local' },
    update: {},
    create: {
      email: 'dealer1@portal.local', password: await hash('dealer123'), fullName: 'Jan Kowalski',
      role: 'DEALER', companyName: 'Auto-Salon Kowalski Sp. z o.o.', nip: '5223311314', phone: '600100200',
    },
  });
  await prisma.user.upsert({
    where: { email: 'dealer2@portal.local' },
    update: {},
    create: {
      email: 'dealer2@portal.local', password: await hash('dealer123'), fullName: 'Piotr Nowak',
      role: 'DEALER', companyName: 'MotoNowak', nip: '7010001122', phone: '600300400',
    },
  });
  console.log('   ✓ admin@portal.local / admin123, importer@portal.local / importer123, dealer1|2@portal.local / dealer123');
  return admin;
}

async function seedSampleListing(adminId: string) {
  console.log('→ Przykładowe ogłoszenie + aukcja...');
  const existing = await prisma.listing.findFirst({ where: { vin: 'KMHXX00XXXX000001' } });
  if (existing) {
    console.log('   ✓ już istnieje — pomijam');
    return;
  }

  const listing = await prisma.listing.create({
    data: {
      status: 'PUBLISHED',
      vin: 'KMHXX00XXXX000001',
      numerRejestracyjny: 'WA12345',
      rokProdukcji: 2023,
      marka: 'Hyundai',
      model: 'Tucson',
      wersja: 'Platinum 1.6 T-GDI HEV',
      nadwozie: 'SUV',
      segment: 'C',
      dataRejestracji: new Date('2023-05-10'),
      data1stRejestracji: new Date('2023-05-10'),
      przebieg: 42000,
      silnikPojemnosc: 1598,
      silnikNazwa: '1.6 T-GDI Hybrid',
      moc: 230,
      rodzajPaliwa: 'HYBRYDA',
      skrzyniaRodzaj: 'AUTOMATYCZNA',
      skrzyniaNazwa: '6AT',
      naped: 'NA_CZTERY_KOLA',
      kolorZewnetrzny: 'Szary',
      kolorNazwa: 'Amazon Gray',
      tapicerkaRodzaj: 'Skóra',
      tapicerkaNazwa: 'Czarna skóra',
      kola: 'Alu 19"',
      kolaSezon: 'LATO',
      liczbaMiejsc: 5,
      liczbaDrzwi: 5,
      rodzajZakupu: 'Faktura VAT 23%',
      cenaNetto: 121951.22,
      cenaBrutto: 150000.0,
      vat: 28048.78,
      vatStawka: 23,
      czyPowypadkowy: false,
      opis: 'Auto z pierwszej ręki, serwisowane w ASO, komplet kół.',
      createdById: adminId,
    },
  });

  // Kilka przykładowych wartości wyposażenia
  const fieldByCode = async (code: string) => prisma.equipmentField.findUnique({ where: { code } });
  const sample: Array<[string, string]> = [
    ['ABS', 'true'],
    ['ESC', 'true'],
    ['CZUJNIKI_PARKOWANIA', JSON.stringify(['Przednie', 'Tylne'])],
    ['KAMERY_PARKOWANIA', '360 stopni'],
    ['KLIMAT_KLIMATYZACJA', 'Trzystrefowa'],
    ['SWIATLA_PRZEDNIE_MIJANIA', 'Ledowe'],
    ['CARPLAY', 'Bezprzewodowy'],
    ['PRZEDNIE_KOMFORT', JSON.stringify(['Ogrzewanie', 'Wentylowanie'])],
    ['WNETRZE_TAPICERKA', 'Skóra naturalna'],
  ];
  for (const [code, value] of sample) {
    const field = await fieldByCode(code);
    if (field) {
      await prisma.listingEquipment.create({ data: { listingId: listing.id, fieldId: field.id, value } });
    }
  }

  const now = Date.now();
  await prisma.auction.create({
    data: {
      listingId: listing.id,
      status: 'ACTIVE',
      startAt: new Date(now - 60 * 60 * 1000), // rozpoczęta godzinę temu
      endAt: new Date(now + 7 * 24 * 60 * 60 * 1000), // koniec za 7 dni
      cenaWywolawcza: 150000.0,
      minPostapienie: 500.0,
    },
  });
  console.log('   ✓ Hyundai Tucson — aukcja aktywna (7 dni)');
}

async function main() {
  console.log('\n🌱 Seed portalu aukcyjnego\n');
  await seedDictionary();
  const admin = await seedUsers();
  await seedSampleListing(admin.id);
  console.log('\n✅ Seed zakończony\n');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
