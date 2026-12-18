/**
 * Idempotent seed. Creates roles, the admin account (from env), restaurant settings,
 * categories, customization groups, sample products and sample promotions.
 * No real contact details are written: phone and WhatsApp stay empty until the admin sets them.
 * Products have no images; the storefront shows a branded placeholder until photos are uploaded.
 */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { existsSync } from 'fs';
import { join } from 'path';

// Prisma CLI and npm do not read .env for this script; load the API env files explicitly.
// Shell variables always win because loadEnvFile does not override existing values.
for (const f of [join(__dirname, '..', '.env'), join(__dirname, '..', '..', '..', '.env')]) {
  if (existsSync(f)) process.loadEnvFile(f);
}

const prisma = new PrismaClient();
const D = (v: string) => v; // decimal strings

async function main() {
  const adminEmail = process.env.ADMIN_SEED_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_SEED_PASSWORD;
  if (!adminEmail || !adminPassword || adminPassword.length < 12 || adminPassword.startsWith('replace_')) {
    throw new Error('Set ADMIN_SEED_EMAIL and a strong ADMIN_SEED_PASSWORD (12+ chars) before seeding');
  }

  const [adminRole, customerRole] = await Promise.all([
    prisma.role.upsert({ where: { name: 'ADMIN' }, update: {}, create: { name: 'ADMIN' } }),
    prisma.role.upsert({ where: { name: 'CUSTOMER' }, update: {}, create: { name: 'CUSTOMER' } }),
  ]);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: { email: adminEmail, passwordHash: await bcrypt.hash(adminPassword, 12), roleId: adminRole.id },
  });

  await prisma.restaurantSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      nameAr: 'شاورما فاميلي',
      nameEn: 'Shawarma Family',
      descriptionAr: 'الشاورما إلها أهل... وأهلها Shawarma Family',
      descriptionEn: 'Shawarma Has a Family. Welcome to Ours.',
      deliveryFee: D('1.000'),
      minimumOrder: D('5.000'),
      estimatedPrepMinutes: 20,
      isOpen: true,
      closedMessageAr: 'المطعم مغلق حالياً',
      closedMessageEn: 'We are closed right now',
      workingHours: {},
      socialLinks: {},
    },
  });

  // ----- categories (sortOrder controls display) -----
  const categories = [
    { slug: 'shawarma', nameAr: 'شاورما', nameEn: 'Shawarma', sortOrder: 1 },
    { slug: 'meals', nameAr: 'وجبات', nameEn: 'Meals', sortOrder: 2 },
    { slug: 'sandwiches', nameAr: 'ساندويشات', nameEn: 'Sandwiches', sortOrder: 3 },
    { slug: 'appetizers', nameAr: 'مقبلات', nameEn: 'Appetizers', sortOrder: 4 },
    { slug: 'fries', nameAr: 'بطاطا', nameEn: 'Fries', sortOrder: 5 },
    { slug: 'sauces', nameAr: 'صوصات', nameEn: 'Sauces', sortOrder: 6 },
    { slug: 'drinks', nameAr: 'مشروبات', nameEn: 'Drinks', sortOrder: 7 },
    { slug: 'offers', nameAr: 'عروض', nameEn: 'Offers', sortOrder: 8 },
  ];
  const cat: Record<string, string> = {};
  for (const c of categories) {
    const row = await prisma.category.upsert({ where: { slug: c.slug }, update: {}, create: c });
    cat[c.slug] = row.id;
  }

  // ----- customization groups & options -----
  const extras = await upsertGroup('extras', { nameAr: 'إضافات', nameEn: 'Extras', type: 'MULTIPLE', minSelect: 0, maxSelect: 4, sortOrder: 1 }, [
    { nameAr: 'جبنة إضافية', nameEn: 'Extra cheese', additionalPrice: D('0.500') },
    { nameAr: 'دجاج إضافي', nameEn: 'Extra chicken', additionalPrice: D('1.500') },
    { nameAr: 'مخلل', nameEn: 'Pickles', additionalPrice: D('0.000') },
    { nameAr: 'بطاطا مقلية', nameEn: 'French fries', additionalPrice: D('1.000') },
  ]);
  const sauces = await upsertGroup('sauces-choice', { nameAr: 'اختيار الصوص', nameEn: 'Sauce', type: 'MULTIPLE', minSelect: 0, maxSelect: 2, sortOrder: 2 }, [
    { nameAr: 'ثومية', nameEn: 'Garlic sauce', additionalPrice: D('0.000') },
    { nameAr: 'طحينة', nameEn: 'Tahini', additionalPrice: D('0.000') },
    { nameAr: 'حار', nameEn: 'Spicy', additionalPrice: D('0.000') },
  ]);

  // Sample catalogue, promotions and coupon: demo data only, created when SEED_SAMPLE_DATA=true.
  if (process.env.SEED_SAMPLE_DATA === 'true') {
  // ----- products -----
  const products = [
    { slug: 'chicken-shawarma', categorySlug: 'shawarma', nameAr: 'شاورما دجاج', nameEn: 'Chicken Shawarma', descriptionAr: 'دجاج متبل ومشوي على الطريقة التقليدية', descriptionEn: 'Marinated chicken, grilled the traditional way', basePrice: D('2.500'), isFeatured: true, isBestseller: true, prepTimeMinutes: 8, sizes: [['صغير', 'Small', D('0.000')], ['وسط', 'Medium', D('1.000')], ['كبير', 'Large', D('2.000')]], groups: [extras, sauces] },
    { slug: 'arabic-shawarma', categorySlug: 'shawarma', nameAr: 'شاورما عربي', nameEn: 'Arabic Shawarma', descriptionAr: 'لحم متبل مع خبز عربي طازج', descriptionEn: 'Seasoned meat in fresh Arabic bread', basePrice: D('3.000'), isBestseller: true, prepTimeMinutes: 8, sizes: [], groups: [extras, sauces] },
    { slug: 'saj-shawarma', categorySlug: 'shawarma', nameAr: 'شاورما صاج', nameEn: 'Saj Shawarma', descriptionAr: 'ملفوفة على الصاج مع الثوم والخضار', descriptionEn: 'Rolled on saj bread with garlic and vegetables', basePrice: D('3.500'), isNew: true, prepTimeMinutes: 10, sizes: [], groups: [extras, sauces] },
    { slug: 'shawarma-meal', categorySlug: 'meals', nameAr: 'وجبة شاورما', nameEn: 'Shawarma Meal', descriptionAr: 'شاورما مع بطاطا ومشروب', descriptionEn: 'Shawarma with fries and a drink', basePrice: D('4.500'), isPromotional: true, prepTimeMinutes: 12, sizes: [], groups: [extras, sauces] },
    { slug: 'family-shawarma', categorySlug: 'meals', nameAr: 'شاورما عائلية', nameEn: 'Family Shawarma', descriptionAr: 'وجبة عائلية تكفي 4 أشخاص', descriptionEn: 'Family platter for four', basePrice: D('12.000'), discountPrice: D('10.500'), isFeatured: true, isPromotional: true, prepTimeMinutes: 20, sizes: [], groups: [extras, sauces] },
    { slug: 'french-fries', categorySlug: 'fries', nameAr: 'بطاطا مقلية', nameEn: 'French Fries', descriptionAr: 'بطاطا مقرمشة مع ملح', descriptionEn: 'Crispy salted fries', basePrice: D('1.250'), prepTimeMinutes: 6, sizes: [['صغير', 'Small', D('0.000')], ['كبير', 'Large', D('0.750')]], groups: [sauces] },
    { slug: 'garlic-sauce', categorySlug: 'sauces', nameAr: 'ثومية', nameEn: 'Garlic Sauce', descriptionAr: 'صوص ثوم منزلي', descriptionEn: 'House garlic sauce', basePrice: D('0.500'), sizes: [], groups: [] },
    { slug: 'soft-drink', categorySlug: 'drinks', nameAr: 'مشروبات غازية', nameEn: 'Soft Drinks', descriptionAr: 'تشكيلة من المشروبات الغازية', descriptionEn: 'Assorted soft drinks', basePrice: D('0.750'), sizes: [], groups: [] },
  ];
  for (const p of products) {
    const existing = await prisma.product.findUnique({ where: { slug: p.slug } });
    if (existing) continue;
    const created = await prisma.product.create({
      data: {
        slug: p.slug,
        categoryId: cat[p.categorySlug],
        nameAr: p.nameAr, nameEn: p.nameEn,
        descriptionAr: p.descriptionAr, descriptionEn: p.descriptionEn,
        basePrice: p.basePrice,
        discountPrice: p.discountPrice ?? null,
        isFeatured: p.isFeatured ?? false,
        isBestseller: p.isBestseller ?? false,
        isNew: p.isNew ?? false,
        isPromotional: p.isPromotional ?? false,
        prepTimeMinutes: p.prepTimeMinutes,
        sizes: { create: p.sizes.map(([nameAr, nameEn, priceDelta], i) => ({ nameAr, nameEn, priceDelta, sortOrder: i })) },
      },
    });
    for (const [i, g] of p.groups.entries()) {
      await prisma.productCustomizationGroup.create({ data: { productId: created.id, groupId: g, sortOrder: i } });
    }
  }

  // ----- sample promotions (edit or delete in the admin dashboard) -----
  const offerExists = await prisma.offer.findFirst({ where: { nameEn: 'Shawarma Weekend' } });
  if (!offerExists) {
    await prisma.offer.create({
      data: {
        nameAr: 'عرض الشاورما', nameEn: 'Shawarma Weekend',
        descriptionAr: 'خصم 10% على كل الشاورما', descriptionEn: '10% off all shawarma',
        discountType: 'PERCENT', value: D('10.000'), minOrderValue: D('0.000'),
        categories: { create: [{ categoryId: cat['shawarma'] }] },
      },
    });
  }
  const couponExists = await prisma.coupon.findUnique({ where: { code: 'WELCOME5' } });
  if (!couponExists) {
    await prisma.coupon.create({ data: { code: 'WELCOME5', discountType: 'FIXED', value: D('5.000'), minOrderTotal: D('10.000') } });
  }

  }

  console.log(`Seed complete (sample data: ${process.env.SEED_SAMPLE_DATA === 'true' ? 'yes' : 'no'}).`);
}

async function upsertGroup(
  key: string,
  g: { nameAr: string; nameEn: string; type: 'SINGLE' | 'MULTIPLE'; minSelect: number; maxSelect: number; sortOrder: number },
  options: Array<{ nameAr: string; nameEn: string; additionalPrice: string }>,
): Promise<string> {
  const existing = await prisma.customizationGroup.findFirst({ where: { nameEn: g.nameEn } });
  if (existing) return existing.id;
  const group = await prisma.customizationGroup.create({
    data: { ...g, options: { create: options.map((o, i) => ({ ...o, sortOrder: i })) } },
  });
  void key;
  return group.id;
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
