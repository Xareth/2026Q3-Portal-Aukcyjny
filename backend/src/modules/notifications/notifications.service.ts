/**
 * Opis: Powiadomienia wewnątrzaplikacyjne (dzwonek w panelu). Tworzenie,
 * lista dla użytkownika, licznik nieprzeczytanych i oznaczanie jako przeczytane.
 */
import { prisma } from '../../core/database/client.js';

type NotifyPayload = { type: string; title: string; body: string; auctionId?: string | null };

export const NotificationsService = {
  /** Id wszystkich aktywnych pracowników importera (odbiorcy powiadomień o ofertach). */
  async importerStaffIds(): Promise<string[]> {
    const staff = await prisma.user.findMany({
      where: { role: { in: ['ADMIN', 'IMPORTER_EDITOR'] }, isActive: true },
      select: { id: true },
    });
    return staff.map((s) => s.id);
  },

  async notify(userId: string, p: NotifyPayload) {
    return prisma.notification.create({
      data: { userId, type: p.type, title: p.title, body: p.body, auctionId: p.auctionId ?? null },
    });
  },

  /** Powiadom wielu odbiorców (deduplikacja, pomijanie pustych). */
  async notifyMany(userIds: string[], p: NotifyPayload) {
    const ids = [...new Set(userIds)].filter(Boolean);
    if (!ids.length) return;
    await prisma.notification.createMany({
      data: ids.map((userId) => ({
        userId, type: p.type, title: p.title, body: p.body, auctionId: p.auctionId ?? null,
      })),
    });
  },

  async list(userId: string, limit = 30) {
    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: limit }),
      prisma.notification.count({ where: { userId, isRead: false } }),
    ]);
    return { items, unreadCount };
  },

  async markRead(userId: string, id: string) {
    await prisma.notification.updateMany({ where: { id, userId }, data: { isRead: true } });
    return { ok: true };
  },

  async markAllRead(userId: string) {
    await prisma.notification.updateMany({ where: { userId, isRead: false }, data: { isRead: true } });
    return { ok: true };
  },
};
