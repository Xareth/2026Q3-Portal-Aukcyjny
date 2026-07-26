/**
 * Opis: Wspólne ścieżki katalogów na przesłane pliki (galerie zdjęć ogłoszeń).
 */
import path from 'path';

export const STORAGE_DIR = path.resolve(process.env.STORAGE_DIR || './storage');
export const UPLOADS_DIR = path.join(STORAGE_DIR, 'uploads');

/** Katalog na zdjęcia konkretnego ogłoszenia. */
export function listingUploadDir(listingId: string): string {
  return path.join(UPLOADS_DIR, 'listings', listingId);
}

/** Publiczny URL zdjęcia (serwowane przez @fastify/static pod /uploads). */
export function listingPhotoUrl(listingId: string, filename: string): string {
  return `/uploads/listings/${listingId}/${filename}`;
}

/** Katalog na zdjęcia szkody. */
export function damageUploadDir(damageId: string): string {
  return path.join(UPLOADS_DIR, 'damages', damageId);
}

/** Publiczny URL zdjęcia szkody. */
export function damagePhotoUrl(damageId: string, filename: string): string {
  return `/uploads/damages/${damageId}/${filename}`;
}

/** Katalog na załączniki (dokumenty) konkretnego ogłoszenia. */
export function attachmentDir(listingId: string): string {
  return path.join(UPLOADS_DIR, 'attachments', listingId);
}

/** Publiczny URL załącznika ogłoszenia. */
export function attachmentUrl(listingId: string, filename: string): string {
  return `/uploads/attachments/${listingId}/${filename}`;
}

/** Katalog na pliki brandingu (logo, favicon). */
export function brandingDir(): string {
  return path.join(UPLOADS_DIR, 'branding');
}

/** Publiczny URL pliku brandingu. */
export function brandingUrl(filename: string): string {
  return `/uploads/branding/${filename}`;
}
