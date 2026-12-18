import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CartLineForTotals, OptionInput, lineOfferDiscount, unitPriceFor, validateSelections, PricingError } from '@shawarma/shared';
import { decimalToFils } from '../../common/utils/money';

export type DbClient = Prisma.TransactionClient | import('../../common/prisma/prisma.service').PrismaService;

/** A cart line priced from database values only. Client-supplied prices are never read. */
export interface PricedLine extends CartLineForTotals {
  cartItemId: string;
  productId: string;
  productNameAr: string;
  productNameEn: string;
  sizeId: string | null;
  sizeNameAr: string | null;
  sizeNameEn: string | null;
  sizeDelta: number;
  basePriceFils: number;
  discountFils: number | null;
  options: Array<{ optionId: string; groupNameAr: string; groupNameEn: string; optionNameAr: string; optionNameEn: string; additionalPrice: number }>;
  specialInstructions: string | null;
  offerId: string | null;
}

/**
 * Prices every line of a cart against current DB values and applies the best
 * active automatic offer per line. Throws 409 if any item became unavailable.
 */
export async function priceCart(db: DbClient, cartId: string, now: Date): Promise<PricedLine[]> {
  const cart = await db.cart.findUnique({
    where: { id: cartId },
    include: {
      items: {
        orderBy: { createdAt: 'asc' },
        include: {
          product: { include: { category: true, sizes: true, customizationGroups: { include: { group: { include: { options: true } } } } } },
          size: true,
          options: { include: { option: { include: { group: true } } } },
        },
      },
    },
  });
  if (!cart) throw new BadRequestException({ code: 'CART_NOT_FOUND', message: 'Cart not found' });

  const lines: PricedLine[] = [];
  for (const item of cart.items) {
    const p = item.product;
    const unavailable = (msg: string) =>
      new ConflictException({ code: 'CART_ITEM_UNAVAILABLE', message: msg, details: { cartItemId: item.id } });

    if (!p.isActive || !p.isAvailable || !p.category.isActive) {
      throw unavailable(`"${p.nameEn}" is currently unavailable`);
    }

    let sizeDelta = 0;
    if (item.sizeId) {
      const size = p.sizes.find((s) => s.id === item.sizeId);
      if (!size || !size.isAvailable) throw unavailable(`Selected size for "${p.nameEn}" is unavailable`);
      sizeDelta = decimalToFils(size.priceDelta);
    }

    // Option must belong to a group attached to this product, and be available.
    const attachedGroupIds = new Set(p.customizationGroups.filter((pg) => pg.group.isActive).map((pg) => pg.groupId));
    const optionInputs: OptionInput[] = [];
    const optionSnapshots: PricedLine['options'] = [];
    for (const sel of item.options) {
      const o = sel.option;
      if (!attachedGroupIds.has(o.groupId) || !o.isAvailable) throw unavailable(`A selected option for "${p.nameEn}" is unavailable`);
      optionInputs.push({
        optionId: o.id,
        groupId: o.groupId,
        additionalPrice: decimalToFils(o.additionalPrice),
        minSelect: o.group.minSelect,
        maxSelect: o.group.maxSelect,
        isRequired: o.group.isRequired,
      });
      optionSnapshots.push({
        optionId: o.id,
        groupNameAr: o.group.nameAr,
        groupNameEn: o.group.nameEn,
        optionNameAr: o.nameAr,
        optionNameEn: o.nameEn,
        additionalPrice: decimalToFils(o.additionalPrice),
      });
    }

    const groupRules = p.customizationGroups
      .filter((pg) => pg.group.isActive)
      .map((pg) => ({ groupId: pg.groupId, minSelect: pg.group.minSelect, maxSelect: pg.group.maxSelect, isRequired: pg.group.isRequired }));
    try {
      validateSelections(optionInputs, groupRules);
      const basePriceFils = decimalToFils(p.basePrice);
      const discountFils = p.discountPrice ? decimalToFils(p.discountPrice) : null;
      const unitPrice = unitPriceFor({ basePrice: basePriceFils, discountPrice: discountFils, sizeDelta, options: optionInputs });
      lines.push({
        cartItemId: item.id,
        productId: p.id,
        productNameAr: p.nameAr,
        productNameEn: p.nameEn,
        sizeId: item.sizeId,
        sizeNameAr: item.size?.nameAr ?? null,
        sizeNameEn: item.size?.nameEn ?? null,
        sizeDelta,
        basePriceFils,
        discountFils,
        options: optionSnapshots,
        specialInstructions: item.specialInstructions,
        quantity: item.quantity,
        unitPrice,
        offerId: null,
      });
    } catch (e) {
      if (e instanceof PricingError) throw new BadRequestException({ code: e.code, message: e.message });
      throw e;
    }
  }

  await applyAutomaticOffers(db, lines, now);
  return lines;
}

/** Best eligible active offer per line (by line discount). Offer min-order is checked against the cart subtotal. */
async function applyAutomaticOffers(db: DbClient, lines: PricedLine[], now: Date): Promise<void> {
  const offers = await db.offer.findMany({
    where: {
      isActive: true,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
      ],
    },
    include: { products: true, categories: true },
  });
  if (offers.length === 0) return;

  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const categoryByProduct = new Map<string, string>();
  const productCategories = await db.product.findMany({
    where: { id: { in: lines.map((l) => l.productId) } },
    select: { id: true, categoryId: true },
  });
  for (const p of productCategories) categoryByProduct.set(p.id, p.categoryId);

  for (const line of lines) {
    const lineTotal = line.unitPrice * line.quantity;
    let best = 0;
    let bestId: string | null = null;
    for (const o of offers) {
      if (subtotal < decimalToFils(o.minOrderValue)) continue;
      const eligible =
        o.products.some((op) => op.productId === line.productId) ||
        o.categories.some((oc) => oc.categoryId === categoryByProduct.get(line.productId));
      if (!eligible) continue;
      const d = lineOfferDiscount({ discountType: o.discountType, value: decimalToFils(o.value) }, lineTotal);
      if (d > best) {
        best = d;
        bestId = o.id;
      }
    }
    line.offerDiscount = best;
    line.offerId = bestId;
  }
}
