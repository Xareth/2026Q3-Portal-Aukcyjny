/**
 * Opis: Generator zastępczych zdjęć pojazdu (PNG) — bez zewnętrznych zależności.
 *
 * Służy wyłącznie do testów galerii: każde ogłoszenie dostaje kilka wyraźnie
 * różniących się kadrów, żeby dało się sprawdzić miniatury, przełączanie zdjęcia
 * głównego i podgląd pełnoekranowy. Obrazy są oznaczone napisem „PODGLĄD",
 * żeby nikt nie pomylił ich ze zdjęciami rzeczywistego auta.
 *
 * Pliki są prawdziwymi PNG-ami z poprawną sygnaturą, więc przechodzą walidację
 * uploadu po magic bytes (core/utils/fileType.ts) tak samo jak zdjęcia z aparatu.
 */
import zlib from 'zlib';

// ── Minimalna czcionka bitmapowa 5×7 ────────────────────────────────────────

const FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '01010', '00100', '00100', '00100', '01010', '10001'],
  Y: ['10001', '01010', '00100', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  3: ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
};

const GLYPH_W = 5;
const GLYPH_H = 7;

/** Zamienia tekst na mapę pikseli (Set kluczy „x,y") w skali `scale`. */
function textMask(text, scale) {
  const mask = new Set();
  let cursor = 0;
  for (const ch of text.toUpperCase()) {
    const glyph = FONT[ch] ?? FONT[' '];
    for (let gy = 0; gy < GLYPH_H; gy++) {
      for (let gx = 0; gx < GLYPH_W; gx++) {
        if (glyph[gy][gx] !== '1') continue;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            mask.add(`${(cursor + gx) * scale + sx},${gy * scale + sy}`);
          }
        }
      }
    }
    cursor += GLYPH_W + 1; // odstęp międzyznakowy
  }
  return { mask, width: Math.max(0, cursor - 1) * scale, height: GLYPH_H * scale };
}

// ── Zapis PNG ───────────────────────────────────────────────────────────────

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** Składa PNG (RGB, 8 bit) z funkcji zwracającej kolor piksela. */
function encodePng(width, height, pixel) {
  const stride = 1 + width * 3;
  const raw = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const row = y * stride;
    raw[row] = 0; // filtr: brak
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixel(x, y);
      const i = row + 1 + x * 3;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // głębia bitowa
  ihdr[9] = 2; // typ koloru: truecolor RGB
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ── Kolory ──────────────────────────────────────────────────────────────────

function hslToRgb(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

/** Warianty kadru — każdy wygląda inaczej, żeby było widać przełączanie miniatur. */
const WIDOKI = ['PRZOD', 'TYL', 'WNETRZE', 'BOK'];

export const LICZBA_ZDJEC = WIDOKI.length;

/**
 * Generuje zastępcze zdjęcie pojazdu.
 *
 * @param {object} opts
 * @param {string} opts.tytul     nagłówek, np. „KGM KORANDO"
 * @param {string} opts.podtytul  druga linia, np. numer rejestracyjny
 * @param {number} opts.indeks    numer kadru (0-based)
 * @param {number} opts.odcien    odcień bazowy 0–359 (rozróżnia pojazdy)
 * @returns {Buffer} zawartość pliku PNG
 */
export function generujZdjecie({ tytul, podtytul, indeks, odcien }) {
  const W = 800;
  const H = 600;

  const widok = WIDOKI[indeks % WIDOKI.length];
  // Każdy kadr ma inną jasność i lekko przesunięty odcień — miniatury są rozróżnialne.
  const jasnosc = 0.16 + (indeks % WIDOKI.length) * 0.07;
  const [tloR, tloG, tloB] = hslToRgb((odcien + indeks * 12) % 360, 0.45, jasnosc);
  const [akcentR, akcentG, akcentB] = hslToRgb((odcien + indeks * 12 + 20) % 360, 0.6, jasnosc + 0.12);

  const naglowek = textMask(tytul.slice(0, 22), 5);
  const opisWidoku = textMask(`${widok}  ${indeks + 1}/${WIDOKI.length}`, 4);
  const stopka = textMask(`PODGLAD - ${podtytul}`.slice(0, 34), 3);

  const naglowekX = Math.round((W - naglowek.width) / 2);
  const naglowekY = 200;
  const widokX = Math.round((W - opisWidoku.width) / 2);
  const widokY = 300;
  const stopkaX = Math.round((W - stopka.width) / 2);
  const stopkaY = 520;

  return encodePng(W, H, (x, y) => {
    // Ukośne pasy — tekstura, która pokazuje, że to grafika zastępcza
    const pas = ((x + y) % 96) < 48;
    let r = tloR, g = tloG, b = tloB;
    if (pas) { r += 6; g += 6; b += 6; }

    // Ramka
    if (x < 4 || y < 4 || x >= W - 4 || y >= H - 4) return [akcentR, akcentG, akcentB];

    // Pas pod stopkę
    if (y > 480) { r = Math.round(r * 0.6); g = Math.round(g * 0.6); b = Math.round(b * 0.6); }

    if (naglowek.mask.has(`${x - naglowekX},${y - naglowekY}`)) return [245, 245, 247];
    if (opisWidoku.mask.has(`${x - widokX},${y - widokY}`)) return [akcentR + 60, akcentG + 60, akcentB + 60];
    if (stopka.mask.has(`${x - stopkaX},${y - stopkaY}`)) return [170, 170, 175];

    return [r, g, b];
  });
}
