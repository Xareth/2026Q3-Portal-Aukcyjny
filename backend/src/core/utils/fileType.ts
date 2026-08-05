/**
 * Opis: Rozpoznawanie rzeczywistego typu pliku po sygnaturze (magic bytes) oraz
 * bezpieczny zapis przesłanych plików.
 *
 * Zasada: deklarowany przez klienta nagłówek MIME i oryginalna nazwa pliku NIE są
 * traktowane jako źródło prawdy — służą wyłącznie do wyświetlenia. Typ i rozszerzenie
 * zapisywanego pliku wynikają z jego zawartości. Dzięki temu nie da się wgrać pliku
 * HTML/wykonywalnego podszywając się pod obrazek.
 */
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { pipeline } from 'stream/promises';
import type { MultipartFile } from '@fastify/multipart';
import { BadRequestError } from '../exceptions/ApiError.js';

/** Rodziny formatów rozpoznawane po sygnaturze. */
export type FileFamily =
  | 'jpeg' | 'png' | 'gif' | 'webp' | 'avif' | 'heic'
  | 'pdf' | 'zip' | 'ole' | 'text' | 'svg' | 'ico';

interface FamilyRule {
  /** Kanoniczny MIME zapisywany w bazie i używany przy serwowaniu. */
  mime: string;
  /** Kanoniczne rozszerzenie nadawane plikowi. */
  ext: string;
  /** Dodatkowe rozszerzenia dopuszczalne dla tej sygnatury (gdy sam nagłówek ich nie rozróżnia). */
  exts?: string[];
  /** Mapa rozszerzenie → MIME dla rodzin kontenerowych (np. ZIP: docx/xlsx). */
  extMime?: Record<string, string>;
}

const FAMILIES: Record<FileFamily, FamilyRule> = {
  jpeg: { mime: 'image/jpeg', ext: '.jpg', exts: ['.jpg', '.jpeg'] },
  png: { mime: 'image/png', ext: '.png' },
  gif: { mime: 'image/gif', ext: '.gif' },
  webp: { mime: 'image/webp', ext: '.webp' },
  avif: { mime: 'image/avif', ext: '.avif' },
  heic: { mime: 'image/heic', ext: '.heic', exts: ['.heic', '.heif'] },
  ico: { mime: 'image/x-icon', ext: '.ico' },
  pdf: { mime: 'application/pdf', ext: '.pdf' },
  svg: { mime: 'image/svg+xml', ext: '.svg' },
  text: { mime: 'text/plain', ext: '.txt', exts: ['.txt', '.csv'], extMime: { '.csv': 'text/csv' } },
  zip: {
    mime: 'application/zip',
    ext: '.zip',
    exts: ['.zip', '.docx', '.xlsx'],
    extMime: {
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    },
  },
  ole: {
    mime: 'application/x-ole-storage',
    ext: '.doc',
    exts: ['.doc', '.xls'],
    extMime: { '.doc': 'application/msword', '.xls': 'application/vnd.ms-excel' },
  },
};

/** Zestawy rodzin dopuszczalne w poszczególnych miejscach aplikacji. */
export const IMAGE_FAMILIES: FileFamily[] = ['jpeg', 'png', 'webp', 'avif'];
export const BRANDING_FAMILIES: FileFamily[] = ['jpeg', 'png', 'webp', 'avif', 'svg', 'ico'];
export const DOCUMENT_FAMILIES: FileFamily[] = [
  'pdf', 'jpeg', 'png', 'webp', 'avif', 'gif', 'heic', 'zip', 'ole', 'text',
];

/** Ile bajtów początku pliku wystarcza do rozpoznania sygnatury. */
const HEAD_BYTES = 4096;

function sigAt(buf: Buffer, sig: number[], offset = 0): boolean {
  if (buf.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) if (buf[offset + i] !== sig[i]) return false;
  return true;
}

function textAt(buf: Buffer, offset: number, length: number): string {
  return buf.subarray(offset, offset + length).toString('latin1');
}

/** Marki ISO-BMFF (ftyp) rozpoznawane jako obrazy. */
const BMFF_BRANDS: Record<string, FileFamily> = {
  avif: 'avif', avis: 'avif',
  heic: 'heic', heix: 'heic', heim: 'heic', heis: 'heic',
  hevc: 'heic', hevx: 'heic', mif1: 'heic', msf1: 'heic',
};

/** Rozpoznaje rodzinę pliku po sygnaturze binarnej. Zwraca null dla formatów tekstowych. */
function detectBinary(head: Buffer): FileFamily | null {
  if (sigAt(head, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (sigAt(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (textAt(head, 0, 6) === 'GIF87a' || textAt(head, 0, 6) === 'GIF89a') return 'gif';
  if (textAt(head, 0, 4) === 'RIFF' && textAt(head, 8, 4) === 'WEBP') return 'webp';
  if (textAt(head, 4, 4) === 'ftyp') {
    const brand = textAt(head, 8, 4).toLowerCase();
    if (BMFF_BRANDS[brand]) return BMFF_BRANDS[brand];
  }
  if (textAt(head, 0, 5) === '%PDF-') return 'pdf';
  // ZIP: lokalny nagłówek, pusty katalog lub archiwum dzielone
  if (sigAt(head, [0x50, 0x4b, 0x03, 0x04])
    || sigAt(head, [0x50, 0x4b, 0x05, 0x06])
    || sigAt(head, [0x50, 0x4b, 0x07, 0x08])) return 'zip';
  // Starsze formaty Office (OLE Compound File)
  if (sigAt(head, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return 'ole';
  if (sigAt(head, [0x00, 0x00, 0x01, 0x00])) return 'ico';
  return null;
}

/** Czy bufor wygląda na zwykły tekst (bez bajtów zerowych i śmieci binarnych). */
function looksLikeText(head: Buffer): boolean {
  if (head.length === 0) return false;
  let suspicious = 0;
  for (const byte of head) {
    if (byte === 0x00) return false;
    // Dozwolone znaki sterujące: tab, LF, CR, form feed
    const isControl = byte < 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0d && byte !== 0x0c;
    if (isControl) suspicious++;
  }
  return suspicious / head.length < 0.02;
}

/** Czy tekst zaczyna się od znacznika HTML/XML (nie chcemy tego w plikach .txt/.csv). */
function startsWithMarkup(head: Buffer): boolean {
  const start = head.subarray(0, 512).toString('utf8').trimStart().toLowerCase();
  return start.startsWith('<!doctype')
    || start.startsWith('<html')
    || start.startsWith('<?xml')
    || start.startsWith('<svg')
    || start.startsWith('<script')
    || start.startsWith('<%');
}

/** Czy zawartość to SVG (XML z elementem <svg>) — sprawdzane tylko tam, gdzie SVG jest dozwolony. */
function looksLikeSvg(head: Buffer): boolean {
  if (!looksLikeText(head)) return false;
  const start = head.subarray(0, 1024).toString('utf8').toLowerCase();
  return start.includes('<svg');
}

/**
 * Odrzuca SVG z aktywną treścią. Nagłówki serwowania (nosniff + Content-Disposition)
 * i tak neutralizują wykonanie, ale nie wpuszczamy takich plików do systemu.
 */
function svgHasActiveContent(content: string): boolean {
  const s = content.toLowerCase();
  return s.includes('<script')
    || s.includes('<foreignobject')
    || s.includes('javascript:')
    || /\son\w+\s*=/.test(s);
}

export interface ResolvedUpload {
  /** Kanoniczny MIME wynikający z zawartości pliku. */
  mime: string;
  /** Rozszerzenie nadawane plikowi przy zapisie (z kropką). */
  ext: string;
  family: FileFamily;
}

/**
 * Ustala rzeczywisty typ pliku na podstawie zawartości i sprawdza, czy mieści się
 * w dozwolonym zestawie rodzin. Deklarowany MIME jest ignorowany; oryginalna nazwa
 * służy wyłącznie do wyboru rozszerzenia w obrębie rozpoznanej rodziny.
 */
export function resolveUploadType(
  head: Buffer,
  originalName: string,
  allowed: FileFamily[],
): ResolvedUpload {
  let family = detectBinary(head);

  if (!family && allowed.includes('svg') && looksLikeSvg(head)) family = 'svg';
  if (!family && allowed.includes('text') && looksLikeText(head) && !startsWithMarkup(head)) family = 'text';

  if (!family || !allowed.includes(family)) {
    throw new BadRequestError(
      'Nieobsługiwany format pliku — zawartość nie odpowiada żadnemu z dozwolonych typów.',
    );
  }

  const rule = FAMILIES[family];
  const declaredExt = path.extname(originalName).toLowerCase();
  const ext = rule.exts?.includes(declaredExt) ? declaredExt : rule.ext;
  const mime = rule.extMime?.[ext] ?? rule.mime;

  return { mime, ext, family };
}

/**
 * Zapisuje przesłany plik po weryfikacji jego rzeczywistej zawartości.
 *
 * Plik trafia najpierw pod nazwę tymczasową (bez rozszerzenia, więc nieserwowalną
 * jako cokolwiek aktywnego), a dopiero po pomyślnej walidacji dostaje docelową nazwę
 * `{uuid}{rozszerzenie z zawartości}`. Przy odrzuceniu plik jest kasowany.
 */
export async function saveValidatedUpload(
  file: MultipartFile,
  dir: string,
  allowed: FileFamily[],
): Promise<{ filename: string; mime: string; size: number; family: FileFamily }> {
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(dir, `.tmp-${randomUUID()}`);

  // Przerwane połączenie w trakcie przesyłania zostawiało plik tymczasowy na dysku
  // na zawsze — nic go potem nie sprzątało.
  try {
    await pipeline(file.file, fs.createWriteStream(tmpPath));
  } catch (err) {
    await fs.promises.unlink(tmpPath).catch(() => {});
    throw err;
  }

  // @fastify/multipart sygnalizuje przekroczenie limitu rozmiaru na strumieniu
  if ((file.file as any).truncated) {
    await fs.promises.unlink(tmpPath).catch(() => {});
    throw new BadRequestError('Plik jest za duży (limit 25 MB).');
  }

  let resolved: ResolvedUpload;
  try {
    const handle = await fs.promises.open(tmpPath, 'r');
    try {
      const buffer = Buffer.alloc(HEAD_BYTES);
      const { bytesRead } = await handle.read(buffer, 0, HEAD_BYTES, 0);
      const head = buffer.subarray(0, bytesRead);

      if (bytesRead === 0) throw new BadRequestError('Przesłany plik jest pusty.');

      resolved = resolveUploadType(head, file.filename || '', allowed);

      if (resolved.family === 'svg') {
        const content = await fs.promises.readFile(tmpPath, 'utf8');
        if (svgHasActiveContent(content)) {
          throw new BadRequestError('Plik SVG zawiera aktywną treść (skrypty) — odrzucono.');
        }
      }
    } finally {
      await handle.close();
    }
  } catch (err) {
    await fs.promises.unlink(tmpPath).catch(() => {});
    throw err;
  }

  const filename = `${randomUUID()}${resolved.ext}`;
  await fs.promises.rename(tmpPath, path.join(dir, filename));
  const size = fs.statSync(path.join(dir, filename)).size;

  return { filename, mime: resolved.mime, size, family: resolved.family };
}

/** Bezpieczny Content-Type do serwowania pliku z katalogu uploadów (po rozszerzeniu). */
export function safeContentType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const byExt: Record<string, string> = {
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.png': 'image/png', '.gif': 'image/gif',
    '.webp': 'image/webp', '.avif': 'image/avif',
    '.heic': 'image/heic', '.heif': 'image/heic',
    '.ico': 'image/x-icon',
    '.pdf': 'application/pdf',
    '.txt': 'text/plain; charset=utf-8',
    '.csv': 'text/csv; charset=utf-8',
    // SVG serwujemy jako obrazek, ale zawsze z nosniff + Content-Disposition,
    // więc bezpośrednie wejście na URL pobiera plik zamiast go renderować.
    '.svg': 'image/svg+xml',
  };
  // Wszystko inne (zip/docx/xlsx/doc/xls) — strumień bajtów, nigdy nie renderowany.
  return byExt[ext] ?? 'application/octet-stream';
}
