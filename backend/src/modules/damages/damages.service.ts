/**
 * Opis: Szkody komunikacyjne ogłoszenia — opis, kwota i zdjęcia. CRUD + upload zdjęć.
 */
import fs from 'fs';
import path from 'path';
import { pipeline } from 'stream/promises';
import { randomUUID } from 'crypto';
import type { MultipartFile } from '@fastify/multipart';
import { prisma } from '../../core/database/client.js';
import { NotFoundError, BadRequestError } from '../../core/exceptions/ApiError.js';
import { damageUploadDir, damagePhotoUrl, UPLOADS_DIR } from '../../core/utils/uploads.js';
import { logAuctionChangeForListing } from '../../core/utils/auctionActivity.js';

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

function num(d: any): number | null {
  if (d === null || d === undefined) return null;
  return typeof d === 'number' ? d : Number(d.toString());
}

function damageView(d: any) {
  return {
    id: d.id,
    listingId: d.listingId,
    opis: d.opis,
    kwota: num(d.kwota),
    order: d.order,
    photos: d.photos ?? [],
    createdAt: d.createdAt,
  };
}

export const DamagesService = {
  async listByListing(listingId: string) {
    const damages = await prisma.listingDamage.findMany({
      where: { listingId },
      orderBy: { order: 'asc' },
      include: { photos: { orderBy: { order: 'asc' } } },
    });
    return damages.map(damageView);
  },

  async create(
    listingId: string,
    input: { opis?: string | null; kwota?: number | string | null },
    actor?: { id?: string | null; name?: string | null },
  ) {
    const listing = await prisma.listing.findUnique({ where: { id: listingId } });
    if (!listing) throw new NotFoundError('Nie znaleziono ogłoszenia.');
    const count = await prisma.listingDamage.count({ where: { listingId } });
    const d = await prisma.listingDamage.create({
      data: { listingId, opis: input.opis ?? null, kwota: (input.kwota as any) ?? null, order: count },
      include: { photos: true },
    });
    await logAuctionChangeForListing(listingId, actor ?? null, 'Dodano szkodę komunikacyjną');
    return damageView(d);
  },

  async update(id: string, input: { opis?: string | null; kwota?: number | string | null }) {
    const d = await prisma.listingDamage.findUnique({ where: { id } });
    if (!d) throw new NotFoundError('Nie znaleziono szkody.');
    const updated = await prisma.listingDamage.update({
      where: { id },
      data: { opis: input.opis, kwota: input.kwota as any },
      include: { photos: { orderBy: { order: 'asc' } } },
    });
    return damageView(updated);
  },

  async remove(id: string) {
    const d = await prisma.listingDamage.findUnique({ where: { id }, include: { photos: true } });
    if (!d) throw new NotFoundError('Nie znaleziono szkody.');
    // usuń pliki z dysku
    try {
      const dir = damageUploadDir(id);
      if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      /* ignoruj */
    }
    await prisma.listingDamage.delete({ where: { id } });
    return { ok: true };
  },

  async uploadPhotos(damageId: string, files: MultipartFile[]) {
    const d = await prisma.listingDamage.findUnique({ where: { id: damageId } });
    if (!d) throw new NotFoundError('Nie znaleziono szkody.');
    const dir = damageUploadDir(damageId);
    fs.mkdirSync(dir, { recursive: true });
    let index = await prisma.damagePhoto.count({ where: { damageId } });
    for (const file of files) {
      if (!ALLOWED.includes(file.mimetype)) {
        throw new BadRequestError(`Nieobsługiwany format: ${file.mimetype}. Dozwolone: JPG, PNG, WebP, AVIF.`);
      }
      const ext = path.extname(file.filename) || '.jpg';
      const filename = `${randomUUID()}${ext}`;
      const filepath = path.join(dir, filename);
      await pipeline(file.file, fs.createWriteStream(filepath));
      await prisma.damagePhoto.create({
        data: {
          damageId,
          filename,
          url: damagePhotoUrl(damageId, filename),
          mimeType: file.mimetype,
          size: fs.statSync(filepath).size,
          order: index++,
        },
      });
    }
    return this.getOne(damageId);
  },

  async removePhoto(photoId: string) {
    const p = await prisma.damagePhoto.findUnique({ where: { id: photoId } });
    if (!p) throw new NotFoundError('Nie znaleziono zdjęcia.');
    try {
      const fp = path.join(UPLOADS_DIR, 'damages', p.damageId, p.filename);
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    } catch {
      /* ignoruj */
    }
    await prisma.damagePhoto.delete({ where: { id: photoId } });
    return this.getOne(p.damageId);
  },

  async getOne(id: string) {
    const d = await prisma.listingDamage.findUnique({ where: { id }, include: { photos: { orderBy: { order: 'asc' } } } });
    return d ? damageView(d) : null;
  },
};
