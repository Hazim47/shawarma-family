import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { filsToDecimalString } from '../../common/utils/money';
import { priceCart } from '../pricing/cart-pricer';
import { AddCartItemDto, UpdateCartItemDto } from './dto';

const MAX_LINES = 40;

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  async create(): Promise<{ token: string }> {
    const token = randomBytes(24).toString('hex');
    await this.prisma.cart.create({ data: { token } });
    return { token };
  }

  /** Returns the cart with each line priced from the database (display only; totals are computed at quote/order time). */
  async get(token: string) {
    const cart = await this.byToken(token);
    // An unavailable line makes priceCart throw 409 CART_ITEM_UNAVAILABLE with cartItemId; the client removes it.
    const lines = await priceCart(this.prisma, cart.id, new Date());
    return {
      token,
      itemCount: lines.reduce((s, l) => s + l.quantity, 0),
      subtotal: filsToDecimalString(lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0)),
      items: lines.map((l) => ({
        id: l.cartItemId,
        productId: l.productId,
        nameAr: l.productNameAr,
        nameEn: l.productNameEn,
        sizeId: l.sizeId,
        sizeNameAr: l.sizeNameAr,
        sizeNameEn: l.sizeNameEn,
        options: l.options.map((o) => ({ id: o.optionId, nameAr: o.optionNameAr, nameEn: o.optionNameEn, groupNameAr: o.groupNameAr, groupNameEn: o.groupNameEn, additionalPrice: filsToDecimalString(o.additionalPrice) })),
        specialInstructions: l.specialInstructions,
        quantity: l.quantity,
        unitPrice: filsToDecimalString(l.unitPrice),
        lineTotal: filsToDecimalString(l.unitPrice * l.quantity),
        offerDiscount: filsToDecimalString(l.offerDiscount ?? 0),
      })),
    };
  }

  async addItem(token: string, dto: AddCartItemDto) {
    const cart = await this.byToken(token);
    const count = await this.prisma.cartItem.count({ where: { cartId: cart.id } });
    if (count >= MAX_LINES) throw new BadRequestException({ code: 'CART_FULL', message: 'Cart has too many items' });
    await this.validateConfiguration(dto.productId, dto.sizeId ?? null, dto.optionIds);
    await this.prisma.cartItem.create({
      data: {
        cartId: cart.id,
        productId: dto.productId,
        sizeId: dto.sizeId ?? null,
        quantity: dto.quantity,
        specialInstructions: dto.specialInstructions?.trim() || null,
        options: { create: [...new Set(dto.optionIds)].map((optionId) => ({ optionId })) },
      },
    });
    await this.verifyPriceable(cart.id);
    return this.get(token);
  }

  async updateItem(token: string, itemId: string, dto: UpdateCartItemDto) {
    const cart = await this.byToken(token);
    const item = await this.prisma.cartItem.findFirst({ where: { id: itemId, cartId: cart.id } });
    if (!item) throw new NotFoundException({ code: 'CART_ITEM_NOT_FOUND', message: 'Cart item not found' });

    const sizeId = dto.sizeId === undefined ? item.sizeId : dto.sizeId;
    const optionIds = dto.optionIds ?? (await this.prisma.cartItemOption.findMany({ where: { cartItemId: itemId } })).map((o) => o.optionId);
    if (dto.sizeId !== undefined || dto.optionIds !== undefined) {
      await this.validateConfiguration(item.productId, sizeId, optionIds);
    }
    await this.prisma.$transaction(async (tx) => {
      if (dto.optionIds !== undefined) {
        await tx.cartItemOption.deleteMany({ where: { cartItemId: itemId } });
        await tx.cartItemOption.createMany({ data: [...new Set(optionIds)].map((optionId) => ({ cartItemId: itemId, optionId })) });
      }
      await tx.cartItem.update({
        where: { id: itemId },
        data: {
          sizeId,
          quantity: dto.quantity ?? item.quantity,
          specialInstructions: dto.specialInstructions === undefined ? item.specialInstructions : dto.specialInstructions.trim() || null,
        },
      });
    });
    await this.verifyPriceable(cart.id);
    return this.get(token);
  }

  async removeItem(token: string, itemId: string) {
    const cart = await this.byToken(token);
    const res = await this.prisma.cartItem.deleteMany({ where: { id: itemId, cartId: cart.id } });
    if (res.count === 0) throw new NotFoundException({ code: 'CART_ITEM_NOT_FOUND', message: 'Cart item not found' });
    return this.get(token);
  }

  async clear(token: string) {
    const cart = await this.byToken(token);
    await this.prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    return this.get(token);
  }

  // ---------- helpers ----------

  async byToken(token: string) {
    const cart = await this.prisma.cart.findUnique({ where: { token } });
    if (!cart) throw new NotFoundException({ code: 'CART_NOT_FOUND', message: 'Cart not found' });
    return cart;
  }

  /** Ensures product, size and options are valid together before storing the line. */
  private async validateConfiguration(productId: string, sizeId: string | null, optionIds: string[]) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { sizes: true, category: true, customizationGroups: { include: { group: { include: { options: true } } } } },
    });
    if (!product || !product.isActive) throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found' });
    if (!product.isAvailable || !product.category.isActive) {
      throw new BadRequestException({ code: 'PRODUCT_UNAVAILABLE', message: 'Product is currently unavailable' });
    }
    if (sizeId) {
      const size = product.sizes.find((s) => s.id === sizeId);
      if (!size || !size.isAvailable) throw new BadRequestException({ code: 'SIZE_INVALID', message: 'Size is not valid for this product' });
    } else if (product.sizes.some((s) => s.isAvailable)) {
      throw new BadRequestException({ code: 'SIZE_REQUIRED', message: 'Please choose a size' });
    }
    const allowed = new Map<string, { available: boolean; groupActive: boolean }>();
    for (const pg of product.customizationGroups) {
      for (const o of pg.group.options) allowed.set(o.id, { available: o.isAvailable, groupActive: pg.group.isActive });
    }
    for (const id of optionIds) {
      const a = allowed.get(id);
      if (!a || !a.available || !a.groupActive) throw new BadRequestException({ code: 'OPTION_INVALID', message: 'One or more options are not valid for this product' });
    }
  }

  /** Rejects an update that would leave the cart unpriceable (e.g. group rules violated). */
  private async verifyPriceable(cartId: string) {
    await priceCart(this.prisma, cartId, new Date());
  }
}
