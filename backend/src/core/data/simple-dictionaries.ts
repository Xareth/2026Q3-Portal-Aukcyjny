/**
 * Opis: Dane startowe słowników prostych (rodzaje paliwa, segmenty, kolory).
 * Używane do bootstrapu, gdy dany słownik jest pusty.
 */

// Rodzaje paliwa. showsBattery = w formularzu ogłoszenia pokazuj pola baterii.
export const FUEL_SEED: { name: string; showsBattery: boolean }[] = [
  { name: 'Benzyna', showsBattery: false },
  { name: 'Diesel', showsBattery: false },
  { name: 'LPG', showsBattery: false },
  { name: 'CNG', showsBattery: false },
  { name: 'Hybryda', showsBattery: true },
  { name: 'Hybryda plug-in (PHEV)', showsBattery: true },
  { name: 'EREV', showsBattery: true },
  { name: 'Elektryczny', showsBattery: true },
  { name: 'Wodór', showsBattery: true },
  { name: 'Etanol (E85)', showsBattery: false },
  { name: 'Inne', showsBattery: false },
];

export const SEGMENT_SEED: string[] = [
  'A – miejskie',
  'B – małe',
  'C – kompaktowe',
  'D – klasa średnia',
  'E – wyższa średnia',
  'F – luksusowe',
  'SUV',
  'Crossover',
  'Coupe',
  'Kabriolet',
  'Kombi',
  'Minivan / MPV',
  'Pickup',
  'Van / dostawcze',
  'Sportowe',
];

// Stawki VAT: [nazwa, wartość %]
export const VAT_SEED: [string, number][] = [
  ['23%', 23],
  ['8%', 8],
  ['5%', 5],
  ['0%', 0],
];

// Rodzaje zakupu: [nazwa, czy rozlicza pełny VAT (netto/brutto)]
export const PURCHASE_SEED: [string, boolean][] = [
  ['Umowa skupu', false],
  ['VAT zwolniony', false],
  ['VAT pełny', true],
];

// [nazwa, hex]
export const COLOR_SEED: [string, string][] = [
  ['Czarny', '#000000'],
  ['Biały', '#FFFFFF'],
  ['Srebrny', '#C0C0C0'],
  ['Szary', '#808080'],
  ['Grafitowy', '#3A3A3A'],
  ['Czerwony', '#D32029'],
  ['Bordowy', '#6D1A1A'],
  ['Niebieski', '#0050C8'],
  ['Granatowy', '#0A1F44'],
  ['Błękitny', '#4FC3F7'],
  ['Zielony', '#2E7D32'],
  ['Żółty', '#FFD600'],
  ['Pomarańczowy', '#FF6D00'],
  ['Brązowy', '#795548'],
  ['Beżowy', '#E8DCC0'],
  ['Złoty', '#C9A227'],
  ['Fioletowy', '#6A1B9A'],
  ['Różowy', '#E91E63'],
];
