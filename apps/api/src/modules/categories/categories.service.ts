import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { slugify } from '../../common/utils/slug';
import { CreateCategoryDto, UpdateCategoryDto } from './dto';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Public: active categories only, ordered for display. */
  listPublic() {
    return this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
      select: { id: true, slug: true, nameAr: true, nameEn: true, imageUrl: true, sortOrder: true },
    });
  }

  listAdmin() {
    return this.prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
      include: { _count: { select: { products: true } } },
    });
  }

  async create(dto: CreateCategoryDto) {
    try {
      return await this.prisma.category.create({ data: { ...dto, slug: dto.slug ?? slugify(dto.nameEn) } });
    } catch (e) {
      throw this.mapUnique(e);
    }
  }

  async update(id: string, dto: UpdateCategoryDto) {
    await this.ensure(id);
    return this.prisma.category.update({ where: { id }, data: dto });
  }

  /** Refuses to delete a category that still has products, so no product is silently orphaned. */
  async remove(id: string): Promise<void> {
    await this.ensure(id);
    const count = await this.prisma.product.count({ where: { categoryId: id } });
    if (count > 0) {
      throw new ConflictException({ code: 'CATEGORY_NOT_EMPTY', message: `Category still has ${count} product(s). Move or delete them first.` });
    }
    await this.prisma.category.delete({ where: { id } });
  }

  private async ensure(id: string) {
    const c = await this.prisma.category.findUnique({ where: { id } });
    if (!c) throw new NotFoundException({ code: 'CATEGORY_NOT_FOUND', message: 'Category not found' });
    return c;
  }

  private mapUnique(e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return new ConflictException({ code: 'SLUG_TAKEN', message: 'A category with this slug already exists' });
    }
    return e as Error;
  }
}
