/**
 * Opis: Załączniki ogłoszenia (dokumenty: specyfikacja, dokumenty szkodowe, PDF-y).
 * Upload przez importera; pliki dostępne publicznie pod /uploads/attachments/...
 * (ten sam model co zdjęcia), więc otwierają się także na aukcji.
 */
import fs from 'fs';
import path from 'path';
import { prisma } from '../../core/database/client.js';
import type { MultipartFile } from '@fastify/multipart';
import { NotFoundError } from '../../core/exceptions/ApiError.js';
import { attachmentDir, attachmentUrl, UPLOADS_DIR } from '../../core/utils/uploads.js';
import { saveValidatedUpload, DOCUMENT_FAMILIES } from '../../core/utils/fileType.js';
import { sanitizeFileName } from '../../core/utils/validators.js';
import { logAuctionChangeForListing } from '../../core/utils/auctionActivity.js';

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
      // Typ i rozszerzenie wynikają z rzeczywistej zawartości pliku, nie z deklaracji klienta.
      const saved = await saveValidatedUpload(file, dir, DOCUMENT_FAMILIES);
      const originalName = sanitizeFileName(file.filename) || saved.filename;
      await prisma.listingAttachment.create({
        data: {
          listingId,
          filename: saved.filename,
          originalName,
          url: attachmentUrl(listingId, saved.filename),
          mimeType: saved.mime,
          size: saved.size,
          order: index++,
        },
      });
      addedNames.push(originalName);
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
