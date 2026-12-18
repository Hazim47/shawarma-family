import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { decimalToFils, filsToDecimalString } from '../../common/utils/money';
import { AddressDto, UpdateProfileDto } from './dto';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  private async profileFor(userId: string) {
    const profile = await this.prisma.customerProfile.findUnique({ where: { userId } });
    if (!profile) throw new NotFoundException({ code: 'PROFILE_NOT_FOUND', message: 'Customer profile not found' });
    return profile;
  }

  async getMe(userId: string) {
    const profile = await this.prisma.customerProfile.findUniqueOrThrow({
      where: { userId },
      include: { user: { select: { email: true } }, addresses: { orderBy: { createdAt: 'desc' } } },
    });
    return {
      id: profile.id,
      fullName: profile.fullName,
      phone: profile.phone,
      email: profile.user.email,
      addresses: profile.addresses,
    };
  }

  async updateMe(userId: string, dto: UpdateProfileDto) {
    const profile = await this.profileFor(userId);
    return this.prisma.customerProfile.update({ where: { id: profile.id }, data: dto });
  }

  async listAddresses(userId: string) {
    const profile = await this.profileFor(userId);
    return this.prisma.address.findMany({ where: { customerProfileId: profile.id }, orderBy: { createdAt: 'desc' } });
  }

  async createAddress(userId: string, dto: AddressDto) {
    const profile = await this.profileFor(userId);
    return this.prisma.address.create({ data: { ...dto, customerProfileId: profile.id } });
  }

  async updateAddress(userId: string, id: string, dto: AddressDto) {
    const profile = await this.profileFor(userId);
    await this.ownedAddress(profile.id, id);
    return this.prisma.address.update({ where: { id }, data: dto });
  }

  async deleteAddress(userId: string, id: string): Promise<void> {
    const profile = await this.profileFor(userId);
    await this.ownedAddress(profile.id, id);
    await this.prisma.address.delete({ where: { id } });
  }

  private async ownedAddress(profileId: string, addressId: string) {
    const address = await this.prisma.address.findFirst({ where: { id: addressId, customerProfileId: profileId } });
    if (!address) throw new NotFoundException({ code: 'ADDRESS_NOT_FOUND', message: 'Address not found' });
    return address;
  }

  async orderHistory(userId: string) {
    const profile = await this.profileFor(userId);
    const orders = await this.prisma.order.findMany({
      where: { customerProfileId: profile.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { id: true, orderNumber: true, status: true, total: true, orderType: true, createdAt: true },
    });
    return orders.map((o) => ({ ...o, total: filsToDecimalString(decimalToFils(o.total)) }));
  }

  /** Admin: searchable customer list with aggregate order stats computed from the database. */
  async adminList(search: string | undefined, page: number, pageSize: number) {
    const where = search
      ? { OR: [{ fullName: { contains: search, mode: 'insensitive' as const } }, { phone: { contains: search } }, { user: { email: { contains: search, mode: 'insensitive' as const } } }] }
      : {};
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.customerProfile.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { email: true, createdAt: true } }, orders: { select: { total: true, status: true } } },
      }),
      this.prisma.customerProfile.count({ where }),
    ]);
    return {
      total,
      page,
      pageSize,
      items: rows.map((p) => {
        const counted = p.orders.filter((o) => o.status !== 'CANCELLED');
        const spendFils = counted.reduce((s, o) => s + decimalToFils(o.total), 0);
        return {
          id: p.id,
          fullName: p.fullName,
          phone: p.phone,
          email: p.user.email,
          registeredAt: p.user.createdAt,
          totalOrders: counted.length,
          totalSpending: filsToDecimalString(spendFils),
        };
      }),
    };
  }

  /**
   * Suspends or reactivates a customer account. Suspension clears the refresh token, so the session cannot
   * be renewed, and JwtAuthGuard rejects the account on its next request, even with a token that is still valid.
   * Policy: an admin cannot change their own status, and admin accounts are not changed through this endpoint.
   */
  async setCustomerStatus(actorId: string, profileId: string, isActive: boolean) {
    const profile = await this.prisma.customerProfile.findUnique({
      where: { id: profileId },
      select: { id: true, userId: true, user: { select: { role: { select: { name: true } } } } },
    });
    if (!profile) throw new NotFoundException({ code: 'CUSTOMER_NOT_FOUND', message: 'Customer not found' });
    if (profile.userId === actorId) {
      throw new ForbiddenException({ code: 'CANNOT_CHANGE_OWN_STATUS', message: 'You cannot change the status of your own account' });
    }
    if (profile.user.role.name !== 'CUSTOMER') {
      throw new ForbiddenException({ code: 'ADMIN_ACCOUNT_PROTECTED', message: 'Admin accounts cannot be changed here' });
    }
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: profile.userId },
        data: { isActive, refreshTokenHash: null },
      }),
      this.prisma.adminActivityLog.create({
        data: {
          actorId,
          action: isActive ? 'CUSTOMER_REACTIVATED' : 'CUSTOMER_SUSPENDED',
          entityType: 'CustomerProfile',
          entityId: profile.id,
        },
      }),
    ]);
    return { id: profile.id, isActive };
  }

  async adminDetail(id: string) {
    const p = await this.prisma.customerProfile.findUnique({
      where: { id },
      include: {
        user: { select: { email: true, createdAt: true, isActive: true } },
        addresses: true,
        orders: { orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, orderNumber: true, status: true, total: true, createdAt: true } },
      },
    });
    if (!p) throw new NotFoundException({ code: 'CUSTOMER_NOT_FOUND', message: 'Customer not found' });
    return {
      id: p.id,
      fullName: p.fullName,
      phone: p.phone,
      email: p.user.email,
      isActive: p.user.isActive,
      registeredAt: p.user.createdAt,
      addresses: p.addresses,
      orders: p.orders.map((o) => ({ ...o, total: filsToDecimalString(decimalToFils(o.total)) })),
    };
  }
}
