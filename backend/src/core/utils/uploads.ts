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

/** Katalog na pliki brandingu (logo, favicon). */
export function brandingDir(): string {
  return path.join(UPLOADS_DIR, 'branding');
}

/** Publiczny URL pliku brandingu. */
export function brandingUrl(filename: string): string {
  return `/uploads/branding/${filename}`;
}
