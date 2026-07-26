/**
 * Opis: Załączniki ogłoszenia (dokumenty: specyfikacja, dokumenty szkodowe, PDF-y).
 * Upload przez importera; pliki dostępne publicznie pod /uploads/attachments/...
 * (ten sam model co zdjęcia), więc otwierają się także na aukcji.
 */
import fs from 'fs';
import path from 'path';
import { pipeline } from 'stream/promises';
import { randomUUID } from 'crypto';
import type { MultipartFile } from '@fastify/multipart';
import { prisma } from '../../core/database/client.js';
import { NotFoundError, BadRequestError } from '../../core/exceptions/ApiError.js';
import { attachmentDir, attachmentUrl, UPLOADS_DIR } from '../../core/utils/uploads.js';
import { logAuctionChangeForListing } from '../../core/utils/auctionActivity.js';

// Dopuszczalne typy dokumentów/obrazów.
const ALLOWED = [
  'application/pdf',
  'image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif', 'image/heic',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain', 'text/csv',
  'application/zip', 'application/x-zip-compressed',
];

function view(a: any) {
  return {
    id: a.id,
    listingId: a.listingId,
    originalName: a.originalName,
    url: a.url,
    mimeType: a.mimeType,
    size: a.size,
    order: a.order,
    createdAt: a.createdAt,
  };
}

export const AttachmentsService = {
  async listByListing(listingId: string) {
    const rows = await prisma.listingAttachment.findMany({ where: { listingId }, orderBy: { order: 'asc' } });
    return rows.map(view);
  },

  async upload(listingId: string, files: MultipartFile[], actor?: { id?: string | null; name?: string | null }) {
    const listing = await prisma.listing.findUnique({ where: { id: listingId } });
    if (!listing) throw new NotFoundError('Nie znaleziono ogłoszenia.');
    const dir = attachmentDir(listingId);
    fs.mkdirSync(dir, { recursive: true });
    const addedNames: string[] = [];
    let index = await prisma.listingAttachment.count({ where: { listingId } });
    for (const file of files) {
      if (!ALLOWED.includes(file.mimetype)) {
        throw new BadRequestError(`Nieobsługiwany format: ${file.mimetype}. Dozwolone: PDF, obrazy, Word, Excel, TXT, CSV, ZIP.`);
      }
      const ext = path.extname(file.filename) || '';
      const filename = `${randomUUID()}${ext}`;
      const filepath = path.join(dir, filename);
      await pipeline(file.file, fs.createWriteStream(filepath));
      await prisma.listingAttachment.create({
        data: {
          listingId,
          filename,
          originalName: file.filename || filename,
          url: attachmentUrl(listingId, filename),
          mimeType: file.mimetype,
          size: fs.statSync(filepath).size,
          order: index++,
        },
      });
      addedNames.push(file.filename || 'plik');
    }
    if (addedNames.length) {
      await logAuctionChangeForListing(listingId, actor ?? null, `Dodano załącznik: ${addedNames.join(', ')}`);
    }
    return this.listByListing(listingId);
  },

  async remove(id: string) {
    const a = await prisma.listingAttachment.findUnique({ where: { id } });
    if (!a) throw new NotFoundError('Nie znaleziono załącznika.');
    try {
      const fp = path.join(UPLOADS_DIR, 'attachments', a.listingId, a.filename);
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    } catch {
      /* ignoruj błędy usuwania pliku */
    }
    await prisma.listingAttachment.delete({ where: { id } });
    return { ok: true };
  },
};
