import { ProductsService } from '../products.service';

const dec = (v: string) => ({ toFixed: (d: number) => Number(v).toFixed(d), toString: () => v });

function fakePrisma() {
  const created: any[] = [];
  return {
    created,
    category: { findUnique: jest.fn(async () => ({ id: 'cat-1' })) },
    product: {
      create: jest.fn(async ({ data }: any) => {
        created.push(data);
        return {
          id: 'p-1', slug: data.slug, nameAr: data.nameAr, nameEn: data.nameEn, descriptionAr: null, descriptionEn: null,
          basePrice: dec(data.basePrice), discountPrice: null, imageUrl: null, isActive: true, isAvailable: true,
          isFeatured: false, isBestseller: false, isNew: false, isPromotional: false, prepTimeMinutes: null, sortOrder: 0,
          category: { id: 'cat-1', slug: 'x', nameAr: 'x', nameEn: 'x', isActive: true },
          images: [], sizes: [], customizationGroups: [], createdAt: new Date(), updatedAt: new Date(),
        };
      }),
    },
  };
}

const baseDto = {
  nameAr: 'شاورما دجاج', nameEn: 'Chicken Shawarma', basePrice: '2.500', categoryId: 'cat-1',
};

describe('ProductsService.create payload', () => {
  it('derives the slug from the English name when none is given', async () => {
    const prisma = fakePrisma();
    const service = new ProductsService(prisma as any);
    await service.create({ ...baseDto } as any);
    expect(prisma.created[0].slug).toBe('chicken-shawarma');
    expect(prisma.created[0].categoryId).toBe('cat-1');
  });

  it('keeps a supplied slug', async () => {
    const prisma = fakePrisma();
    await new ProductsService(prisma as any).create({ ...baseDto, slug: 'my-slug' } as any);
    expect(prisma.created[0].slug).toBe('my-slug');
  });

  it('forwards only the explicit fields, never an unknown DTO property', async () => {
    const prisma = fakePrisma();
    await new ProductsService(prisma as any).create({ ...baseDto, isOwner: true, role: 'ADMIN' } as any);
    expect(Object.keys(prisma.created[0])).not.toContain('isOwner');
    expect(Object.keys(prisma.created[0])).not.toContain('role');
  });

  it('nests sizes as a create list with sort order from their position', async () => {
    const prisma = fakePrisma();
    await new ProductsService(prisma as any).create({
      ...baseDto,
      sizes: [
        { nameAr: 'صغير', nameEn: 'Small', priceDelta: '0.000' },
        { nameAr: 'كبير', nameEn: 'Large', priceDelta: '1.000', isAvailable: false },
      ],
    } as any);
    expect(prisma.created[0].sizes).toEqual({
      create: [
        { nameAr: 'صغير', nameEn: 'Small', priceDelta: '0.000', isAvailable: true, sortOrder: 0 },
        { nameAr: 'كبير', nameEn: 'Large', priceDelta: '1.000', isAvailable: false, sortOrder: 1 },
      ],
    });
  });

  it('rejects a discount that is not below the base price, before any write', async () => {
    const prisma = fakePrisma();
    await expect(
      new ProductsService(prisma as any).create({ ...baseDto, discountPrice: '2.500' } as any),
    ).rejects.toMatchObject({ response: { code: 'BAD_PRICE' } });
    expect(prisma.product.create).not.toHaveBeenCalled();
  });
});
