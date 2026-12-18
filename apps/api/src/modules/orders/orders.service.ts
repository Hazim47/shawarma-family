import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { Prisma } from '@prisma/client';
import { computeTotals, Totals, CouponInput } from '@shawarma/shared';
import { withPricingErrors } from './pricing-errors';
import { PrismaService } from '../../common/prisma/prisma.service';
import { decimalToFils, filsToDecimalString } from '../../common/utils/money';
import { normalizePhone } from '../../common/utils/phone';
import { generateOrderNumber } from '../../common/utils/order-number';
import { priceCart, PricedLine } from '../pricing/cart-pricer';
import { RealtimeService } from '../realtime/realtime.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateOrderDto, OrderTypeDto, PaymentMethodDto, QuoteDto } from './dto';

const TRANSITIONS: Record<string, string[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
};

export { TRANSITIONS };


@Injectable()
export class OrdersService {
  private readonly logger = new Logger('Orders');

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly notifications: NotificationsService,
  ) {}

  // ---------- pricing ----------

  /** Loads the coupon (if any) and converts it to the shared pricing shape. Validation happens in computeTotals. */
  private async loadCoupon(code: string | undefined): Promise<{ id: string; input: CouponInput } | null> {
    if (!code) return null;
    const c = await this.prisma.coupon.findUnique({ where: { code: code.trim().toUpperCase() } });
    if (!c) throw new BadRequestException({ code: 'COUPON_INVALID', message: 'Coupon code is not valid' });
    return {
      id: c.id,
      input: {
        code: c.code,
        discountType: c.discountType,
        value: decimalToFils(c.value), // PERCENT: thousandths of a percent (10 => 10000); FIXED: fils
        minOrderTotal: decimalToFils(c.minOrderTotal),
        startsAt: c.startsAt,
        endsAt: c.endsAt,
        usageLimit: c.usageLimit,
        usedCount: c.usedCount,
        isActive: c.isActive,
      },
    };
  }

  private async settings(db: PrismaService | Prisma.TransactionClient) {
    return db.restaurantSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1, nameAr: 'شاورما فاميلي', nameEn: 'Shawarma Family' } });
  }

  private toLinesForTotals(lines: PricedLine[]) {
    return lines.map((l) => ({ unitPrice: l.unitPrice, quantity: l.quantity, offerDiscount: l.offerDiscount ?? 0 }));
  }

  /** Server-side quote: the only source of truth for totals. */
  async quote(dto: QuoteDto) {
    const cart = await this.prisma.cart.findUnique({ where: { token: dto.cartToken } });
    if (!cart) throw new NotFoundException({ code: 'CART_NOT_FOUND', message: 'Cart not found' });
    const now = new Date();
    const lines = await priceCart(this.prisma, cart.id, now);
    const settings = await this.settings(this.prisma);
    const coupon = await this.loadCoupon(dto.couponCode);
    const totals = withPricingErrors(() => computeTotals({
      lines: this.toLinesForTotals(lines),
      orderType: dto.orderType,
      deliveryFee: decimalToFils(settings.deliveryFee),
      minimumOrder: decimalToFils(settings.minimumOrder),
      coupon: coupon?.input ?? null,
      now,
    }));
    return {
      isOpen: settings.isOpen,
      closedMessage: settings.isOpen ? null : { ar: settings.closedMessageAr, en: settings.closedMessageEn },
      couponApplied: !!coupon,
      totals: this.formatTotals(totals),
      lines: lines.map((l) => ({
        cartItemId: l.cartItemId,
        nameAr: l.productNameAr,
        nameEn: l.productNameEn,
        quantity: l.quantity,
        unitPrice: filsToDecimalString(l.unitPrice),
        lineTotal: filsToDecimalString(l.unitPrice * l.quantity - (l.offerDiscount ?? 0)),
        offerDiscount: filsToDecimalString(l.offerDiscount ?? 0),
      })),
    };
  }

  private formatTotals(t: Totals) {
    return {
      subtotal: filsToDecimalString(t.subtotal),
      discountTotal: filsToDecimalString(t.discountTotal),
      deliveryFee: filsToDecimalString(t.deliveryFee),
      total: filsToDecimalString(t.total),
    };
  }

  // ---------- placing an order ----------

  /**
   * Creates an order atomically: re-prices from the DB, consumes coupon usage conditionally,
   * writes name/price snapshots, status history and a notification, then clears the cart.
   * Retried on order-number collisions; idempotencyKey makes double-submits return the same order.
   */
  async create(dto: CreateOrderDto, userId?: string) {
    this.assertPaymentMatchesType(dto);
    const existing = await this.prisma.order.findUnique({ where: { idempotencyKey: dto.idempotencyKey } });
    if (existing) return this.serializeCreated(existing.id);

    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const orderId = await this.prisma.$transaction(
          (tx) => this.createInTx(tx, dto, userId),
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
        const created = await this.serializeCreated(orderId);
        this.realtime.emitAdmin('order:new', { id: orderId, orderNumber: created.orderNumber });
        return created;
      } catch (e) {
        lastError = e;
        if (e instanceof Prisma.PrismaClientKnownRequestError && (e.code === 'P2002' || e.code === 'P2034')) {
          // P2002: order number or idempotency race. P2034: serialization conflict. Retry.
          const again = await this.prisma.order.findUnique({ where: { idempotencyKey: dto.idempotencyKey } });
          if (again) return this.serializeCreated(again.id);
          continue;
        }
        throw e;
      }
    }
    this.logger.error('Order creation failed after retries', lastError as any);
    throw new ConflictException({ code: 'ORDER_RETRY', message: 'Could not create order, please try again' });
  }

  private assertPaymentMatchesType(dto: CreateOrderDto) {
    if (dto.orderType === OrderTypeDto.DELIVERY) {
      if (dto.paymentMethod !== PaymentMethodDto.CASH_ON_DELIVERY) throw new BadRequestException({ code: 'PAYMENT_INVALID', message: 'Delivery orders are paid in cash on delivery' });
      if (!dto.address) throw new BadRequestException({ code: 'ADDRESS_REQUIRED', message: 'Delivery address is required' });
    } else if (dto.paymentMethod !== PaymentMethodDto.CASH_ON_PICKUP) {
      throw new BadRequestException({ code: 'PAYMENT_INVALID', message: 'Pickup orders are paid in cash on pickup' });
    }
  }

  private async createInTx(tx: Prisma.TransactionClient, dto: CreateOrderDto, userId?: string): Promise<string> {
    const cart = await tx.cart.findUnique({ where: { token: dto.cartToken } });
    if (!cart) throw new NotFoundException({ code: 'CART_NOT_FOUND', message: 'Cart not found' });
    const now = new Date();
    const settings = await this.settings(tx);
    if (!settings.isOpen) {
      throw new ConflictException({ code: 'RESTAURANT_CLOSED', message: settings.closedMessageEn ?? 'The restaurant is closed right now' });
    }

    const lines = await priceCart(tx, cart.id, now);
    if (lines.length === 0) throw new BadRequestException({ code: 'EMPTY_CART', message: 'Cart is empty' });
    const coupon = await this.loadCoupon(dto.couponCode);
    const totals = withPricingErrors(() => computeTotals({
      lines: this.toLinesForTotals(lines),
      orderType: dto.orderType,
      deliveryFee: decimalToFils(settings.deliveryFee),
      minimumOrder: decimalToFils(settings.minimumOrder),
      coupon: coupon?.input ?? null,
      now,
    }));

    if (coupon) {
      // Atomic consumption: fails (0 rows) if the limit was reached by a concurrent order.
      const used = await tx.$executeRaw`
        UPDATE "Coupon" SET "usedCount" = "usedCount" + 1, "updatedAt" = now()
        WHERE id = ${coupon.id} AND ("usageLimit" IS NULL OR "usedCount" < "usageLimit")`;
      if (used === 0) throw new BadRequestException({ code: 'COUPON_EXHAUSTED', message: 'Coupon usage limit reached' });
    }

    const profile = userId ? await tx.customerProfile.findUnique({ where: { userId } }) : null;
    const isDelivery = dto.orderType === OrderTypeDto.DELIVERY;
    const order = await tx.order.create({
      data: {
        orderNumber: generateOrderNumber(now),
        trackingPhone: normalizePhone(dto.customer.phone),
        idempotencyKey: dto.idempotencyKey,
        userId: userId ?? null,
        customerProfileId: profile?.id ?? null,
        customerName: dto.customer.fullName.trim(),
        customerPhone: dto.customer.phone,
        orderType: dto.orderType,
        paymentMethod: dto.paymentMethod,
        status: 'PENDING',
        area: isDelivery ? dto.address!.area.trim() : null,
        street: isDelivery ? dto.address!.street.trim() : null,
        building: isDelivery ? dto.address!.building?.trim() || null : null,
        apartment: isDelivery ? dto.address!.apartment?.trim() || null : null,
        notes: dto.notes?.trim() || null,
        couponCode: coupon?.input.code ?? null,
        subtotal: filsToDecimalString(totals.subtotal),
        discountTotal: filsToDecimalString(totals.discountTotal),
        deliveryFee: filsToDecimalString(totals.deliveryFee),
        total: filsToDecimalString(totals.total),
        items: {
          create: lines.map((l) => ({
            productId: l.productId,
            sizeId: l.sizeId,
            productNameAr: l.productNameAr,
            productNameEn: l.productNameEn,
            sizeNameAr: l.sizeNameAr,
            sizeNameEn: l.sizeNameEn,
            unitPrice: filsToDecimalString(l.unitPrice),
            discountAmount: filsToDecimalString(l.offerDiscount ?? 0),
            quantity: l.quantity,
            lineTotal: filsToDecimalString(l.unitPrice * l.quantity - (l.offerDiscount ?? 0)),
            specialInstructions: l.specialInstructions,
            customizations: {
              create: l.options.map((o) => ({
                optionId: o.optionId,
                groupNameAr: o.groupNameAr,
                groupNameEn: o.groupNameEn,
                optionNameAr: o.optionNameAr,
                optionNameEn: o.optionNameEn,
                additionalPrice: filsToDecimalString(o.additionalPrice),
              })),
            },
          })),
        },
        statusHistory: { create: { toStatus: 'PENDING', note: 'Order placed' } },
      },
    });

    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    await this.notifications.createInTx(tx, {
      type: 'NEW_ORDER',
      titleAr: `طلب جديد ${order.orderNumber}`,
      titleEn: `New order ${order.orderNumber}`,
      body: `${order.customerName} · ${order.orderType} · ${order.total.toFixed(3)} JOD`,
      orderId: order.id,
    });
    return order.id;
  }

  // ---------- reads ----------

  private async serializeCreated(orderId: string) {
    const o = await this.prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: { include: { customizations: true } } } });
    return {
      id: o.id,
      orderNumber: o.orderNumber,
      status: o.status,
      orderType: o.orderType,
      paymentMethod: o.paymentMethod,
      customerName: o.customerName,
      totals: { subtotal: money(o.subtotal), discountTotal: money(o.discountTotal), deliveryFee: money(o.deliveryFee), total: money(o.total) },
      items: o.items.map((i) => ({
        nameAr: i.productNameAr,
        nameEn: i.productNameEn,
        sizeNameEn: i.sizeNameEn,
        quantity: i.quantity,
        unitPrice: money(i.unitPrice),
        lineTotal: money(i.lineTotal),
        options: i.customizations.map((c) => c.optionNameEn),
      })),
      createdAt: o.createdAt,
    };
  }

  /** Public tracking: order number AND phone must both match. Returns only customer-safe fields. */
  async track(orderNumber: string, phone: string) {
    const o = await this.prisma.order.findUnique({
      where: { orderNumber: orderNumber.trim().toUpperCase() },
      include: { statusHistory: { orderBy: { createdAt: 'asc' } } },
    });
    if (!o || o.trackingPhone !== normalizePhone(phone)) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'No order matches these details' });
    }
    return this.customerView(o);
  }

  customerView(o: { id: string; orderNumber: string; status: string; orderType: string; total: Prisma.Decimal; createdAt: Date; updatedAt: Date; statusHistory: Array<{ toStatus: string; createdAt: Date }> }) {
    return {
      id: o.id,
      orderNumber: o.orderNumber,
      status: o.status,
      orderType: o.orderType,
      total: money(o.total),
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
      history: o.statusHistory.map((h) => ({ status: h.toStatus, at: h.createdAt })),
    };
  }

  async listMine(userId: string) {
    const profile = await this.prisma.customerProfile.findUnique({ where: { userId } });
    if (!profile) return [];
    const orders = await this.prisma.order.findMany({
      where: { customerProfileId: profile.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { id: true, orderNumber: true, status: true, orderType: true, total: true, createdAt: true },
    });
    return orders.map((o) => ({ ...o, total: money(o.total) }));
  }

  async detailMine(userId: string, id: string) {
    const profile = await this.prisma.customerProfile.findUnique({ where: { userId } });
    const o = profile
      ? await this.prisma.order.findFirst({
          where: { id, customerProfileId: profile.id },
          include: { items: { include: { customizations: true } }, statusHistory: { orderBy: { createdAt: 'asc' } } },
        })
      : null;
    if (!o) throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found' });
    return { ...this.customerView(o), items: o.items.map((i) => this.itemView(i)), subtotal: money(o.subtotal), deliveryFee: money(o.deliveryFee), discountTotal: money(o.discountTotal), paymentMethod: o.paymentMethod };
  }

  /** Re-adds an earlier order's items to a fresh cart. Items that no longer exist or are unavailable are reported, not silently dropped. */
  async reorder(userId: string, id: string, existingToken?: string) {
    const detail = await this.prisma.order.findFirst({
      where: { id, customerProfile: { userId } },
      include: { items: { include: { customizations: true } } },
    });
    if (!detail) throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found' });
    // Add to the guest's current cart when a valid token is supplied; otherwise start a fresh cart.
    const existing = existingToken ? await this.prisma.cart.findUnique({ where: { token: existingToken } }) : null;
    const token = existing?.token ?? randomBytes(24).toString('hex');
    const cart = existing ?? (await this.prisma.cart.create({ data: { token, userId } }));
    const added: string[] = [];
    const skipped: Array<{ name: string; reason: string }> = [];
    for (const item of detail.items) {
      const product = item.productId ? await this.prisma.product.findUnique({ where: { id: item.productId }, include: { sizes: true, customizationGroups: { include: { group: { include: { options: true } } } } } }) : null;
      if (!product || !product.isActive || !product.isAvailable) {
        skipped.push({ name: item.productNameEn, reason: 'unavailable' });
        continue;
      }
      const sizeOk = !item.sizeId || product.sizes.some((s) => s.id === item.sizeId && s.isAvailable);
      const optionIds = item.customizations.filter((c) => c.optionId).map((c) => c.optionId!);
      const validOptionIds = optionIds.filter((oid) => product.customizationGroups.some((pg) => pg.group.options.some((o) => o.id === oid && o.isAvailable)));
      if (!sizeOk || validOptionIds.length !== optionIds.length) {
        skipped.push({ name: item.productNameEn, reason: 'changed' });
        continue;
      }
      await this.prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId: product.id,
          sizeId: item.sizeId,
          quantity: item.quantity,
          specialInstructions: item.specialInstructions,
          options: { create: validOptionIds.map((optionId) => ({ optionId })) },
        },
      });
      added.push(item.productNameEn);
    }
    return { cartToken: token, added, skipped };
  }

  private itemView(i: any) {
    return {
      nameAr: i.productNameAr, nameEn: i.productNameEn, sizeNameEn: i.sizeNameEn, quantity: i.quantity,
      unitPrice: money(i.unitPrice), lineTotal: money(i.lineTotal), specialInstructions: i.specialInstructions,
      options: i.customizations.map((c: any) => ({ nameAr: c.optionNameAr, nameEn: c.optionNameEn, additionalPrice: money(c.additionalPrice) })),
    };
  }
}

function money(v: Prisma.Decimal | null | undefined): string | null {
  return v == null ? null : v.toFixed(3);
}
