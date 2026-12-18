import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { pageMeta } from '../../common/utils/pagination';
import { RealtimeService } from '../realtime/realtime.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TRANSITIONS } from './orders.service';

export interface AdminOrderFilters {
  search?: string;
  status?: string;
  orderType?: string;
  from?: Date;
  to?: Date;
  page: number;
  pageSize: number;
}

const STATUS_LABEL: Record<string, { ar: string; en: string }> = {
  PENDING: { ar: 'قيد الانتظار', en: 'Pending' },
  CONFIRMED: { ar: 'مؤكد', en: 'Confirmed' },
  PREPARING: { ar: 'قيد التحضير', en: 'Preparing' },
  READY: { ar: 'جاهز', en: 'Ready' },
  OUT_FOR_DELIVERY: { ar: 'في الطريق', en: 'Out for Delivery' },
  DELIVERED: { ar: 'تم التسليم', en: 'Delivered' },
  CANCELLED: { ar: 'ملغي', en: 'Cancelled' },
};

@Injectable()
export class AdminOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(f: AdminOrderFilters) {
    const where: Prisma.OrderWhereInput = {};
    if (f.status) where.status = f.status as any;
    if (f.orderType) where.orderType = f.orderType as any;
    if (f.from || f.to) where.createdAt = { gte: f.from, lte: f.to };
    if (f.search) {
      const t = f.search.slice(0, 80);
      where.OR = [
        { orderNumber: { contains: t.toUpperCase() } },
        { customerName: { contains: t, mode: 'insensitive' } },
        { customerPhone: { contains: t } },
      ];
    }
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (f.page - 1) * f.pageSize,
        take: f.pageSize,
        include: { _count: { select: { items: true } } },
      }),
      this.prisma.order.count({ where }),
    ]);
    return {
      items: rows.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        orderType: o.orderType,
        paymentMethod: o.paymentMethod,
        customerName: o.customerName,
        customerPhone: o.customerPhone,
        total: o.total.toFixed(3),
        itemCount: o._count.items,
        createdAt: o.createdAt,
      })),
      ...pageMeta(f.page, f.pageSize, total),
    };
  }

  async detail(id: string) {
    const o = await this.prisma.order.findUnique({
      where: { id },
      include: {
        items: { orderBy: { createdAt: 'asc' }, include: { customizations: true } },
        statusHistory: { orderBy: { createdAt: 'asc' } },
        customerProfile: { select: { id: true, fullName: true, phone: true, user: { select: { email: true } } } },
      },
    });
    if (!o) throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found' });
    return {
      id: o.id,
      orderNumber: o.orderNumber,
      status: o.status,
      allowedNext: TRANSITIONS[o.status] ?? [],
      orderType: o.orderType,
      paymentMethod: o.paymentMethod,
      customer: { name: o.customerName, phone: o.customerPhone, profileId: o.customerProfile?.id ?? null, email: o.customerProfile?.user.email ?? null },
      delivery: o.orderType === 'DELIVERY' ? { area: o.area, street: o.street, building: o.building, apartment: o.apartment } : null,
      notes: o.notes,
      internalNotes: o.internalNotes,
      couponCode: o.couponCode,
      totals: {
        subtotal: o.subtotal.toFixed(3),
        discountTotal: o.discountTotal.toFixed(3),
        deliveryFee: o.deliveryFee.toFixed(3),
        total: o.total.toFixed(3),
      },
      items: o.items.map((i) => ({
        id: i.id,
        nameAr: i.productNameAr,
        nameEn: i.productNameEn,
        sizeNameEn: i.sizeNameEn,
        quantity: i.quantity,
        unitPrice: i.unitPrice.toFixed(3),
        discountAmount: i.discountAmount.toFixed(3),
        lineTotal: i.lineTotal.toFixed(3),
        specialInstructions: i.specialInstructions,
        options: i.customizations.map((c) => ({ nameAr: c.optionNameAr, nameEn: c.optionNameEn, additionalPrice: c.additionalPrice.toFixed(3) })),
      })),
      history: o.statusHistory.map((h) => ({ from: h.fromStatus, to: h.toStatus, note: h.note, at: h.createdAt })),
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
    };
  }

  /**
   * Status change with transition rules. The update is conditional on the current status,
   * so two staff members acting at once cannot both succeed from the same starting state.
   */
  async changeStatus(id: string, to: string, actorId: string, note?: string) {
    const current = await this.prisma.order.findUnique({ where: { id }, select: { status: true, orderType: true, orderNumber: true } });
    if (!current) throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found' });
    if (!TRANSITIONS[current.status]?.includes(to)) {
      throw new BadRequestException({ code: 'INVALID_TRANSITION', message: `Cannot move from ${current.status} to ${to}` });
    }
    // Delivery orders must pass through OUT_FOR_DELIVERY; pickup orders never do.
    if (to === 'OUT_FOR_DELIVERY' && current.orderType !== 'DELIVERY') {
      throw new BadRequestException({ code: 'INVALID_TRANSITION', message: 'Pickup orders cannot be out for delivery' });
    }
    if (to === 'DELIVERED' && current.status === 'READY' && current.orderType === 'DELIVERY') {
      throw new BadRequestException({ code: 'INVALID_TRANSITION', message: 'Delivery orders must go out for delivery first' });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.order.updateMany({ where: { id, status: current.status }, data: { status: to as any } });
      if (res.count === 0) throw new ConflictException({ code: 'STATUS_CHANGED', message: 'Order was updated by someone else. Refresh and try again.' });
      await tx.orderStatusHistory.create({ data: { orderId: id, fromStatus: current.status as any, toStatus: to as any, note: note?.trim() || null, changedById: actorId } });
      if (to === 'CANCELLED') {
        await this.notifications.createInTx(tx, {
          type: 'ORDER_CANCELLED',
          titleAr: `تم إلغاء الطلب ${current.orderNumber}`,
          titleEn: `Order ${current.orderNumber} cancelled`,
          orderId: id,
        });
      }
      return tx.order.findUniqueOrThrow({ where: { id } });
    });

    const label = STATUS_LABEL[to];
    this.realtime.emitOrder(id, { orderNumber: updated.orderNumber, status: updated.status, label, at: new Date() });
    this.realtime.emitAdmin('order:status', { id, status: updated.status, orderNumber: updated.orderNumber });
    return { id, status: updated.status };
  }

  async updateInternalNotes(id: string, internalNotes: string | null) {
    const res = await this.prisma.order.updateMany({ where: { id }, data: { internalNotes } });
    if (res.count === 0) throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found' });
    return { ok: true };
  }
}
