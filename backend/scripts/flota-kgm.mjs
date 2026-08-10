/**
 * Opis: Zestawienie floty KGM — wspólne źródło danych dla skryptów importu.
 *
 * Używają go `import-kgm.mjs` (zapis wprost do bazy, na serwerze) oraz
 * `wystaw-flote.mjs` (przez API portalu, zdalnie). Zmiana pojazdu w jednym
 * miejscu wystarcza dla obu.
 *
 * `wycena` pochodzi z kolumny STANOWISKO/WYCENA i staje się ceną wywoławczą aukcji.
 * `wycena: null` = brak wyceny w zestawieniu → ogłoszenie powstaje jako szkic bez aukcji.
 * Pola oznaczone w komentarzach jako wywnioskowane nie występowały wprost w danych.
 */

export const FLOTA = [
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
export function zbudujOpis(p) {
  return [
    `Pozycja zestawienia: ${p.lp}`,
    `Ważność polisy do: ${p.polisaDo}`,
    `Badanie techniczne do: ${p.badanieDo}`,
    `Lokalizacja: ${p.lokalizacja}`,
    'Status: DO SPRZEDAŻY',
  ].join('\n');
}
