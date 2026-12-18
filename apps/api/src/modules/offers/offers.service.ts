import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { money } from '../../common/utils/serialize';
import { CouponDto, OfferDto } from './dto';

function parseValue(type: 'PERCENT' | 'FIXED', raw: string): Prisma.Decimal {
  const value = new Prisma.Decimal(raw);
  if (value.lte(0)) throw new BadRequestException({ code: 'BAD_VALUE', message: 'Discount must be positive' });
  if (type === 'PERCENT' && value.gt(100)) throw new BadRequestException({ code: 'BAD_PERCENT', message: 'Percent discount cannot exceed 100' });
  return value;
}

@Injectable()
export class OffersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Public: offers active right now, with human-readable eligibility. */
  async activePublic() {
    const now = new Date();
    const offers = await this.prisma.offer.findMany({
      where: {
        isActive: true,
        AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
      },
      include: { products: { include: { product: { select: { id: true, slug: true, nameAr: true, nameEn: true } } } }, categories: { include: { category: { select: { id: true, slug: true, nameAr: true, nameEn: true } } } } },
      orderBy: { createdAt: 'desc' },
    });
    return offers.map((o) => this.serialize(o));
  }

  listAdmin() {
    return this.prisma.offer.findMany({
      orderBy: { createdAt: 'desc' },
      include: { products: { select: { productId: true } }, categories: { select: { categoryId: true } } },
    }).then((rows) => rows.map((o) => ({
      id: o.id, nameAr: o.nameAr, nameEn: o.nameEn, descriptionAr: o.descriptionAr, descriptionEn: o.descriptionEn,
      discountType: o.discountType, value: money(o.value), minOrderValue: money(o.minOrderValue),
      startsAt: o.startsAt, endsAt: o.endsAt, isActive: o.isActive,
      productIds: o.products.map((p) => p.productId), categoryIds: o.categories.map((c) => c.categoryId),
    })));
  }

  async createOffer(dto: OfferDto) {
    await this.assertTargets(dto.productIds, dto.categoryIds);
    const o = await this.prisma.offer.create({ data: this.offerData(dto, true) });
    return this.getAdminOffer(o.id);
  }

  async updateOffer(id: string, dto: OfferDto) {
    await this.ensureOffer(id);
    await this.assertTargets(dto.productIds, dto.categoryIds);
    await this.prisma.$transaction([
      this.prisma.offer.update({ where: { id }, data: this.offerData(dto, false) }),
      this.prisma.offerProduct.deleteMany({ where: { offerId: id } }),
      this.prisma.offerCategory.deleteMany({ where: { offerId: id } }),
      this.prisma.offerProduct.createMany({ data: (dto.productIds ?? []).map((productId) => ({ offerId: id, productId })) }),
      this.prisma.offerCategory.createMany({ data: (dto.categoryIds ?? []).map((categoryId) => ({ offerId: id, categoryId })) }),
    ]);
    return this.getAdminOffer(id);
  }

  async deleteOffer(id: string): Promise<void> {
    await this.ensureOffer(id);
    await this.prisma.offer.delete({ where: { id } });
  }

  // ---------- coupons ----------

  listCoupons() {
    return this.prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } }).then((rows) => rows.map((c) => this.couponView(c)));
  }

  async createCoupon(dto: CouponDto) {
    try {
      const c = await this.prisma.coupon.create({ data: this.couponData(dto) });
      return this.couponView(c);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException({ code: 'COUPON_CODE_TAKEN', message: 'Coupon code already exists' });
      }
      throw e;
    }
  }

  async updateCoupon(id: string, dto: CouponDto) {
    await this.ensureCoupon(id);
    const c = await this.prisma.coupon.update({ where: { id }, data: this.couponData(dto) });
    return this.couponView(c);
  }

  async deleteCoupon(id: string): Promise<void> {
    await this.ensureCoupon(id);
    // Coupons already used keep their code on the order (couponCode is stored as text), so deletion is safe.
    await this.prisma.coupon.delete({ where: { id } });
  }

  // ---------- helpers ----------

  private async getAdminOffer(id: string) {
    const rows = await this.listAdmin();
    const found = rows.find((r) => r.id === id);
    if (!found) throw new NotFoundException({ code: 'OFFER_NOT_FOUND', message: 'Offer not found' });
    return found;
  }

  private async ensureOffer(id: string) {
    const o = await this.prisma.offer.findUnique({ where: { id }, select: { id: true } });
    if (!o) throw new NotFoundException({ code: 'OFFER_NOT_FOUND', message: 'Offer not found' });
  }

  private async ensureCoupon(id: string) {
    const c = await this.prisma.coupon.findUnique({ where: { id }, select: { id: true } });
    if (!c) throw new NotFoundException({ code: 'COUPON_NOT_FOUND', message: 'Coupon not found' });
  }

  private async assertTargets(productIds?: string[], categoryIds?: string[]) {
    if (productIds?.length) {
      const n = await this.prisma.product.count({ where: { id: { in: productIds } } });
      if (n !== new Set(productIds).size) throw new BadRequestException({ code: 'UNKNOWN_PRODUCT', message: 'One or more products do not exist' });
    }
    if (categoryIds?.length) {
      const n = await this.prisma.category.count({ where: { id: { in: categoryIds } } });
      if (n !== new Set(categoryIds).size) throw new BadRequestException({ code: 'UNKNOWN_CATEGORY', message: 'One or more categories do not exist' });
    }
  }

  private offerData(dto: OfferDto, create: boolean): Prisma.OfferUncheckedCreateInput {
    const value = parseValue(dto.discountType, dto.value);
    const ends = dto.endsAt ? new Date(dto.endsAt) : null;
    const starts = dto.startsAt ? new Date(dto.startsAt) : null;
    if (starts && ends && ends <= starts) throw new BadRequestException({ code: 'BAD_DATES', message: 'End date must be after start date' });
    return {
      nameAr: dto.nameAr, nameEn: dto.nameEn,
      descriptionAr: dto.descriptionAr ?? '', descriptionEn: dto.descriptionEn ?? '',
      discountType: dto.discountType, value,
      minOrderValue: dto.minOrderValue ?? '0',
      startsAt: starts, endsAt: ends,
      isActive: dto.isActive ?? true,
    };
  }

  private couponData(dto: CouponDto): Prisma.CouponUncheckedCreateInput {
    const value = parseValue(dto.discountType, dto.value);
    const ends = dto.endsAt ? new Date(dto.endsAt) : null;
    const starts = dto.startsAt ? new Date(dto.startsAt) : null;
    if (starts && ends && ends <= starts) throw new BadRequestException({ code: 'BAD_DATES', message: 'End date must be after start date' });
    return {
      code: dto.code.toUpperCase(),
      discountType: dto.discountType, value,
      minOrderTotal: dto.minOrderTotal ?? '0',
      startsAt: starts, endsAt: ends,
      usageLimit: dto.usageLimit == null ? null : Number(dto.usageLimit),
      isActive: dto.isActive ?? true,
    } as Prisma.CouponUncheckedCreateInput;
  }

  couponView(c: any) {
    return {
      id: c.id, code: c.code, discountType: c.discountType, value: money(c.value), minOrderTotal: money(c.minOrderTotal),
      startsAt: c.startsAt, endsAt: c.endsAt, usageLimit: c.usageLimit, usedCount: c.usedCount, isActive: c.isActive,
    };
  }

  private serialize(o: any) {
    return {
      id: o.id, nameAr: o.nameAr, nameEn: o.nameEn, descriptionAr: o.descriptionAr, descriptionEn: o.descriptionEn,
      discountType: o.discountType, value: money(o.value), minOrderValue: money(o.minOrderValue),
      startsAt: o.startsAt, endsAt: o.endsAt,
      products: o.products.map((p: any) => p.product),
      categories: o.categories.map((c: any) => c.category),
    };
  }
}
