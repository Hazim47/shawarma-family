import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, NotificationType } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';

export interface NotificationInput {
  type: NotificationType;
  titleAr: string;
  titleEn: string;
  body?: string;
  orderId?: string;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService, private readonly realtime: RealtimeService) {}

  /** Used inside the order transaction. The admin push happens after commit via the caller. */
  createInTx(tx: Prisma.TransactionClient, input: NotificationInput) {
    return tx.notification.create({ data: input });
  }

  async create(input: NotificationInput) {
    const n = await this.prisma.notification.create({ data: input });
    this.realtime.emitAdmin('notification:new', n);
    return n;
  }

  list(unreadOnly: boolean, limit: number) {
    return this.prisma.notification.findMany({
      where: unreadOnly ? { isRead: false } : {},
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  unreadCount() {
    return this.prisma.notification.count({ where: { isRead: false } });
  }

  async markRead(id: string) {
    const res = await this.prisma.notification.updateMany({ where: { id }, data: { isRead: true } });
    if (res.count === 0) throw new NotFoundException({ code: 'NOTIFICATION_NOT_FOUND', message: 'Notification not found' });
    return { ok: true };
  }

  async markAllRead() {
    const res = await this.prisma.notification.updateMany({ where: { isRead: false }, data: { isRead: true } });
    return { updated: res.count };
  }
}
