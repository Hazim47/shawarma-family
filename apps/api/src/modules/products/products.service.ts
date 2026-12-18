import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { unitPriceFor, PricingError } from '@shawarma/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { decimalToFils } from '../../common/utils/money';
import { money } from '../../common/utils/serialize';
import { pageMeta } from '../../common/utils/pagination';
import { slugify } from '../../common/utils/slug';
import { CreateProductDto, ListProductsQuery, ProductBaseDto, UpdateProductDto } from './dto';

const publicInclude = {
  category: { select: { id: true, slug: true, nameAr: true, nameEn: true, isActive: true } },
  images: { orderBy: { sortOrder: 'asc' as const } },
  sizes: { orderBy: { sortOrder: 'asc' as const } },
  customizationGroups: {
    orderBy: { sortOrder: 'asc' as const },
    include: { group: { include: { options: { orderBy: { sortOrder: 'asc' as const } } } } },
  },
};

type ProductRow = Prisma.ProductGetPayload<{ include: typeof publicInclude }>;

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Public listing: only active products in active categories. Availability is returned, not hidden. */
  async listPublic(q: ListProductsQuery) {
    const where: Prisma.ProductWhereInput = { isActive: true, category: { isActive: true } };
    if (q.categorySlug) where.category = { ...(where.category as object), slug: q.categorySlug };
    if (q.categoryId) where.categoryId = q.categoryId;
    if (q.search) where.OR = this.searchClause(q.search);
    if (q.flag === 'featured') where.isFeatured = true;
    if (q.flag === 'bestseller') where.isBestseller = true;
    if (q.flag === 'new') where.isNew = true;
    if (q.flag === 'promotional') where.isPromotional = true;
    return this.paginate(where, q, [{ sortOrder: 'asc' }, { nameEn: 'asc' }], publicInclude, (p) => this.serialize(p));
  }

  async getPublicBySlug(slug: string) {
    const p = await this.prisma.product.findFirst({ where: { slug, isActive: true }, include: publicInclude });
    if (!p) throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found' });
    return this.serialize(p, true);
  }

  async listAdmin(q: ListProductsQuery) {
    const where: Prisma.ProductWhereInput = {};
    if (q.categoryId) where.categoryId = q.categoryId;
    if (q.status === 'active') where.isActive = true;
    if (q.status === 'inactive') where.isActive = false;
    if (q.search) where.OR = this.searchClause(q.search);
    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      q.sort === 'name' ? [{ nameEn: 'asc' }] : q.sort === 'price' ? [{ basePrice: 'asc' }] : q.sort === 'updatedAt' ? [{ updatedAt: 'desc' }] : [{ sortOrder: 'asc' }, { nameEn: 'asc' }];
    return this.paginate(where, q, orderBy, publicInclude, (p) => this.serialize(p, true));
  }

  async getAdmin(id: string) {
    const p = await this.prisma.product.findUnique({ where: { id }, include: publicInclude });
    if (!p) throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found' });
    return this.serialize(p, true);
  }

  async create(dto: CreateProductDto) {
    this.assertPrices(dto);
    await this.assertCategory(dto.categoryId);
    try {
      const p = await this.prisma.product.create({
        data: this.createData(dto),
        include: publicInclude,
      });
      return this.serialize(p, true);
    } catch (e) {
      throw this.mapWriteError(e);
    }
  }

  async update(id: string, dto: UpdateProductDto) {
    const current = await this.prisma.product.findUnique({ where: { id }, include: { sizes: true } });
    if (!current) throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found' });
    this.assertPrices({
      basePrice: dto.basePrice ?? money(current.basePrice)!,
      discountPrice: dto.discountPrice === undefined ? (current.discountPrice ? money(current.discountPrice) : null) : dto.discountPrice,
    });
    if (dto.categoryId) await this.assertCategory(dto.categoryId);

    const ops: Prisma.PrismaPromise<unknown>[] = [];
    if (dto.sizes) {
      const keepIds = dto.sizes.map((s) => s.id).filter((x): x is string => !!x);
      // Sizes referenced by carts/orders are protected by FK SetNull, so removing them keeps history intact.
      ops.push(this.prisma.productSize.deleteMany({ where: { productId: id, id: { notIn: keepIds } } }));
      for (const [i, s] of dto.sizes.entries()) {
        if (s.id) {
          ops.push(this.prisma.productSize.updateMany({ where: { id: s.id, productId: id }, data: this.sizeData(s, i) }));
        } else {
          ops.push(this.prisma.productSize.create({ data: { ...this.sizeData(s, i), productId: id } }));
        }
      }
    }
    ops.push(this.prisma.product.update({ where: { id }, data: { ...this.scalars(dto), categoryId: dto.categoryId } }));
    try {
      await this.prisma.$transaction(ops);
    } catch (e) {
      throw this.mapWriteError(e);
    }
    return this.getAdmin(id);
  }

  async setAvailability(id: string, isAvailable: boolean) {
    await this.ensure(id);
    await this.prisma.product.update({ where: { id }, data: { isAvailable } });
    return this.getAdmin(id);
  }

  async remove(id: string): Promise<void> {
    await this.ensure(id);
    // Order history keeps its own name/price snapshots, so hard delete is safe.
    await this.prisma.product.delete({ where: { id } });
  }

  // ---------- helpers ----------

  private async ensure(id: string) {
    const p = await this.prisma.product.findUnique({ where: { id }, select: { id: true } });
    if (!p) throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found' });
  }

  private async assertCategory(categoryId: string) {
    const c = await this.prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } });
    if (!c) throw new BadRequestException({ code: 'CATEGORY_NOT_FOUND', message: 'Category does not exist' });
  }

  /** Discount must be strictly below base price; checked on the server, never trusted from the client. */
  private assertPrices(p: { basePrice: string; discountPrice?: string | null }) {
    try {
      const base = decimalToFils(p.basePrice);
      if (p.discountPrice) unitPriceFor({ basePrice: base, discountPrice: decimalToFils(p.discountPrice), options: [] });
    } catch (e) {
      if (e instanceof PricingError) throw new BadRequestException({ code: 'BAD_PRICE', message: e.message });
      throw e;
    }
  }

  /**
   * Builds the create payload from explicit fields only. Using one checked/unchecked input type avoids mixing
   * `categoryId` (unchecked) with relation inputs, and an explicit list means a new DTO field is never forwarded
   * to Prisma by accident.
   */
  private createData(dto: CreateProductDto): Prisma.ProductUncheckedCreateInput {
    return {
      slug: dto.slug ?? slugify(dto.nameEn),
      nameAr: dto.nameAr,
      nameEn: dto.nameEn,
      descriptionAr: dto.descriptionAr,
      descriptionEn: dto.descriptionEn,
      basePrice: dto.basePrice,
      discountPrice: dto.discountPrice ?? null,
      imageUrl: dto.imageUrl ?? null,
      isActive: dto.isActive,
      isAvailable: dto.isAvailable,
      isFeatured: dto.isFeatured,
      isBestseller: dto.isBestseller,
      isNew: dto.isNew,
      isPromotional: dto.isPromotional,
      prepTimeMinutes: dto.prepTimeMinutes ?? null,
      sortOrder: dto.sortOrder,
      categoryId: dto.categoryId,
      sizes: dto.sizes?.length ? { create: dto.sizes.map((s, i) => this.sizeData(s, i)) } : undefined,
    };
  }

  private scalars(dto: Partial<ProductBaseDto>) {
    const { sizes, categoryId, discountPrice, basePrice, ...rest } = dto as any;
    const data: Prisma.ProductUncheckedUpdateInput = { ...rest };
    if (basePrice !== undefined) data.basePrice = basePrice;
    if (discountPrice !== undefined) data.discountPrice = discountPrice;
    return data;
  }

  private sizeData(s: { nameAr: string; nameEn: string; priceDelta: string; isAvailable?: boolean; sortOrder?: number }, index: number) {
    return { nameAr: s.nameAr, nameEn: s.nameEn, priceDelta: s.priceDelta, isAvailable: s.isAvailable ?? true, sortOrder: s.sortOrder ?? index };
  }

  private searchClause(term: string): Prisma.ProductWhereInput['OR'] {
    const t = term.slice(0, 80);
    return [
      { nameAr: { contains: t, mode: 'insensitive' } },
      { nameEn: { contains: t, mode: 'insensitive' } },
      { descriptionAr: { contains: t, mode: 'insensitive' } },
      { descriptionEn: { contains: t, mode: 'insensitive' } },
    ];
  }

  private async paginate(
    where: Prisma.ProductWhereInput,
    q: { page?: number; pageSize?: number },
    orderBy: Prisma.ProductOrderByWithRelationInput[],
    include: typeof publicInclude,
    map: (p: ProductRow) => unknown,
  ) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({ where, orderBy, include, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.product.count({ where }),
    ]);
    return { items: rows.map(map), ...pageMeta(page, pageSize, total) };
  }

  /** Serialize product. Customization option prices are included only for the detail/admin views that need them. */
  serialize(p: ProductRow, full = false) {
    return {
      id: p.id,
      slug: p.slug,
      nameAr: p.nameAr,
      nameEn: p.nameEn,
      descriptionAr: p.descriptionAr,
      descriptionEn: p.descriptionEn,
      basePrice: money(p.basePrice),
      discountPrice: money(p.discountPrice),
      imageUrl: p.imageUrl,
      images: p.images.map((i) => ({ url: i.url, sortOrder: i.sortOrder })),
      isActive: p.isActive,
      isAvailable: p.isAvailable,
      isFeatured: p.isFeatured,
      isBestseller: p.isBestseller,
      isNew: p.isNew,
      isPromotional: p.isPromotional,
      prepTimeMinutes: p.prepTimeMinutes,
      sortOrder: p.sortOrder,
      category: p.category,
      sizes: p.sizes.map((s) => ({ id: s.id, nameAr: s.nameAr, nameEn: s.nameEn, priceDelta: money(s.priceDelta), isAvailable: s.isAvailable, sortOrder: s.sortOrder })),
      customizationGroups: p.customizationGroups.map((pg) => ({
        id: pg.group.id,
        nameAr: pg.group.nameAr,
        nameEn: pg.group.nameEn,
        type: pg.group.type,
        isRequired: pg.group.isRequired,
        minSelect: pg.group.minSelect,
        maxSelect: pg.group.maxSelect,
        isActive: pg.group.isActive,
        options: pg.group.options.map((o) => ({ id: o.id, nameAr: o.nameAr, nameEn: o.nameEn, additionalPrice: money(o.additionalPrice), isAvailable: o.isAvailable })),
      })),
      ...(full ? { createdAt: p.createdAt, updatedAt: p.updatedAt } : {}),
    };
  }

  private mapWriteError(e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return new ConflictException({ code: 'DUPLICATE', message: 'Duplicate slug or size name' });
    }
    return e as Error;
  }
}
