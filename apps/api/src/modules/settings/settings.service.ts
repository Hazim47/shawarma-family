import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { money } from '../../common/utils/serialize';
import { UpdateSettingsDto } from './dto';

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Singleton row (id = 1). Created with neutral defaults if missing; no contact details are invented. */
  async get() {
    const s = await this.prisma.restaurantSettings.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1, nameAr: 'شاورما فاميلي', nameEn: 'Shawarma Family' },
    });
    return {
      nameAr: s.nameAr,
      nameEn: s.nameEn,
      descriptionAr: s.descriptionAr,
      descriptionEn: s.descriptionEn,
      logoUrl: s.logoUrl,
      phone: s.phone,
      whatsappNumber: s.whatsappNumber,
      addressAr: s.addressAr,
      addressEn: s.addressEn,
      googleMapsUrl: s.googleMapsUrl,
      workingHours: s.workingHours,
      deliveryFee: money(s.deliveryFee),
      minimumOrder: money(s.minimumOrder),
      estimatedPrepMinutes: s.estimatedPrepMinutes,
      socialLinks: s.socialLinks,
      isOpen: s.isOpen,
      closedMessageAr: s.closedMessageAr,
      closedMessageEn: s.closedMessageEn,
      updatedAt: s.updatedAt,
    };
  }

  async update(dto: UpdateSettingsDto) {
    await this.get();
    const { deliveryFee, minimumOrder, ...rest } = dto;
    await this.prisma.restaurantSettings.update({
      where: { id: 1 },
      data: {
        ...rest,
        ...(deliveryFee !== undefined ? { deliveryFee } : {}),
        ...(minimumOrder !== undefined ? { minimumOrder } : {}),
      } as any,
    });
    return this.get();
  }
}
