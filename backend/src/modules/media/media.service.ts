/**
 * Opis: Obsługa galerii zdjęć ogłoszeń — zapis plików na dysku, zdjęcie główne, kolejność, usuwanie.
 */
import fs from 'fs';
import path from 'path';
import type { MultipartFile } from '@fastify/multipart';
import { prisma } from '../../core/database/client.js';
import { NotFoundError } from '../../core/exceptions/ApiError.js';
import { listingUploadDir, listingPhotoUrl, UPLOADS_DIR } from '../../core/utils/uploads.js';
import { saveValidatedUpload, IMAGE_FAMILIES } from '../../core/utils/fileType.js';

export const MediaService = {
  /** Zapisuje przesłane pliki i tworzy rekordy Photo. */
  async uploadPhotos(listingId: string, files: MultipartFile[]) {
    const listing = await prisma.listing.findUnique({ where: { id: listingId } });
    if (!listing) throw new NotFoundError('Nie znaleziono ogłoszenia.');

    const dir = listingUploadDir(listingId);
    fs.mkdirSync(dir, { recursive: true });

    const existingCount = await prisma.photo.count({ where: { listingId } });
    const hasMain = (await prisma.photo.count({ where: { listingId, isMain: true } })) > 0;

    const created: any[] = [];
    let index = existingCount;
    for (const file of files) {
      // Wyłącznie prawdziwe obrazy — sprawdzane po sygnaturze, nie po deklarowanym MIME.
      const saved = await saveValidatedUpload(file, dir, IMAGE_FAMILIES);

      const photo = await prisma.photo.create({
        data: {
          listingId,
          filename: saved.filename,
          url: listingPhotoUrl(listingId, saved.filename),
          mimeType: saved.mime,
          size: saved.size,
          order: index,
          isMain: !hasMain && created.length === 0, // pierwsze zdjęcie = główne, jeśli brak głównego
        },
      });
      created.push(photo);
      index++;
    }
    return created;
  },

  async listByListing(listingId: string) {
    return prisma.photo.findMany({
      where: { listingId },
      orderBy: [{ isMain: 'desc' }, { order: 'asc' }],
    });
  },

  async setMain(photoId: string) {
    const photo = await prisma.photo.findUnique({ where: { id: photoId } });
    if (!photo) throw new NotFoundError('Nie znaleziono zdjęcia.');
    await prisma.$transaction([
      prisma.photo.updateMany({ where: { listingId: photo.listingId }, data: { isMain: false } }),
      prisma.photo.update({ where: { id: photoId }, data: { isMain: true } }),
    ]);
    return this.listByListing(photo.listingId);
  },

  async reorder(listingId: string, orderedIds: string[]) {
    await prisma.$transaction(
      orderedIds.map((id, idx) =>
        prisma.photo.update({ where: { id }, data: { order: idx } }),
      ),
    );
    return this.listByListing(listingId);
  },

  async remove(photoId: string) {
    const photo = await prisma.photo.findUnique({ where: { id: photoId } });
    if (!photo) throw new NotFoundError('Nie znaleziono zdjęcia.');

    // Usuń plik z dysku (best-effort)
    try {
      const filepath = path.join(UPLOADS_DIR, 'listings', photo.listingId, photo.filename);
      if (fs.existsSync(filepath)) fs.unlinkSync(filepath);
    } catch {
      /* ignoruj błędy usuwania pliku */
    }

    await prisma.photo.delete({ where: { id: photoId } });

    // Jeśli usunięto zdjęcie główne — ustaw kolejne jako główne
    if (photo.isMain) {
      const next = await prisma.photo.findFirst({
        where: { listingId: photo.listingId },
        orderBy: { order: 'asc' },
      });
      if (next) await prisma.photo.update({ where: { id: next.id }, data: { isMain: true } });
    }
    return this.listByListing(photo.listingId);
  },
};
