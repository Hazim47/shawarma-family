import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { money } from '../../common/utils/serialize';
import { CreateGroupDto, CreateOptionDto, UpdateGroupDto, UpdateOptionDto } from './dto';

@Injectable()
export class CustomizationsService {
  constructor(private readonly prisma: PrismaService) {}

  private assertGroupRules(dto: Partial<CreateGroupDto>, current?: { minSelect: number; maxSelect: number; isRequired: boolean }) {
    const min = dto.minSelect ?? current?.minSelect ?? 0;
    const max = dto.maxSelect ?? current?.maxSelect ?? 1;
    const required = dto.isRequired ?? current?.isRequired ?? false;
    if (min > max) throw new BadRequestException({ code: 'GROUP_RULES', message: 'minSelect cannot exceed maxSelect' });
    if (required && min < 1) throw new BadRequestException({ code: 'GROUP_RULES', message: 'Required groups need minSelect of at least 1' });
  }

  listGroups(includeInactive: boolean) {
    return this.prisma.customizationGroup.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
      include: { options: { orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }] } },
    }).then((groups) => groups.map((g) => this.serializeGroup(g)));
  }

  async createGroup(dto: CreateGroupDto) {
    this.assertGroupRules(dto);
    const g = await this.prisma.customizationGroup.create({
      data: { ...dto, type: dto.type ?? 'MULTIPLE', minSelect: dto.minSelect ?? 0, maxSelect: dto.maxSelect ?? 1 },
      include: { options: true },
    });
    return this.serializeGroup(g);
  }

  async updateGroup(id: string, dto: UpdateGroupDto) {
    const current = await this.group(id);
    this.assertGroupRules(dto, current);
    const g = await this.prisma.customizationGroup.update({ where: { id }, data: dto, include: { options: true } });
    return this.serializeGroup(g);
  }

  async deleteGroup(id: string): Promise<void> {
    await this.group(id);
    await this.prisma.customizationGroup.delete({ where: { id } });
  }

  async createOption(groupId: string, dto: CreateOptionDto) {
    await this.group(groupId);
    const o = await this.prisma.customizationOption.create({
      data: { ...dto, groupId, additionalPrice: dto.additionalPrice, isAvailable: dto.isAvailable ?? true },
    });
    return this.serializeOption(o);
  }

  async updateOption(id: string, dto: UpdateOptionDto) {
    await this.option(id);
    const o = await this.prisma.customizationOption.update({ where: { id }, data: dto });
    return this.serializeOption(o);
  }

  async deleteOption(id: string): Promise<void> {
    await this.option(id);
    await this.prisma.customizationOption.delete({ where: { id } });
  }

  /** Replaces the ordered group list of a product (admin). */
  async setProductGroups(productId: string, groupIds: string[]) {
    const product = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!product) throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found' });
    const found = await this.prisma.customizationGroup.count({ where: { id: { in: groupIds } } });
    if (found !== new Set(groupIds).size) throw new BadRequestException({ code: 'UNKNOWN_GROUP', message: 'One or more groups do not exist' });
    await this.prisma.$transaction([
      this.prisma.productCustomizationGroup.deleteMany({ where: { productId } }),
      this.prisma.productCustomizationGroup.createMany({
        data: [...new Set(groupIds)].map((groupId, i) => ({ productId, groupId, sortOrder: i })),
      }),
    ]);
  }

  private async group(id: string) {
    const g = await this.prisma.customizationGroup.findUnique({ where: { id } });
    if (!g) throw new NotFoundException({ code: 'GROUP_NOT_FOUND', message: 'Customization group not found' });
    return g;
  }

  private async option(id: string) {
    const o = await this.prisma.customizationOption.findUnique({ where: { id } });
    if (!o) throw new NotFoundException({ code: 'OPTION_NOT_FOUND', message: 'Option not found' });
    return o;
  }

  serializeOption(o: { id: string; nameAr: string; nameEn: string; additionalPrice: any; isAvailable: boolean; sortOrder: number; groupId: string }) {
    return { id: o.id, nameAr: o.nameAr, nameEn: o.nameEn, additionalPrice: money(o.additionalPrice), isAvailable: o.isAvailable, sortOrder: o.sortOrder, groupId: o.groupId };
  }

  serializeGroup(g: any) {
    return {
      id: g.id, nameAr: g.nameAr, nameEn: g.nameEn, type: g.type, isRequired: g.isRequired,
      minSelect: g.minSelect, maxSelect: g.maxSelect, sortOrder: g.sortOrder, isActive: g.isActive,
      options: (g.options ?? []).map((o: any) => this.serializeOption(o)),
    };
  }
}
