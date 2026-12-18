import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { CustomersService } from '../customers.service';

type Account = { userId: string; role: string; isActive: boolean; refreshTokenHash: string | null };

function setup(accounts: Record<string, Account>) {
  const prisma = {
    customerProfile: {
      findUnique: jest.fn(async ({ where }: any) => {
        const entry = Object.entries(accounts).find(([profileId]) => profileId === where.id);
        if (!entry) return null;
        const [profileId, a] = entry;
        return { id: profileId, userId: a.userId, user: { role: { name: a.role } } };
      }),
    },
    user: {
      update: jest.fn(async ({ where, data }: any) => {
        const a = Object.values(accounts).find((x) => x.userId === where.id)!;
        Object.assign(a, data);
        return a;
      }),
    },
    adminActivityLog: {
      create: jest.fn(async ({ data }: any) => data),
    },
    $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  return { service: new CustomersService(prisma as any), prisma, accounts };
}

describe('CustomersService.setCustomerStatus', () => {
  const base = (): Record<string, Account> => ({
    'profile-c1': { userId: 'user-c1', role: 'CUSTOMER', isActive: true, refreshTokenHash: 'hash-of-refresh' },
    'profile-c2': { userId: 'user-c2', role: 'CUSTOMER', isActive: true, refreshTokenHash: null },
    'profile-admin2': { userId: 'user-admin2', role: 'ADMIN', isActive: true, refreshTokenHash: 'h' },
  });

  it('suspends a customer, ends their refresh session, and writes an audit entry', async () => {
    const { service, accounts, prisma } = setup(base());
    const result = await service.setCustomerStatus('user-admin1', 'profile-c1', false);
    expect(result).toEqual({ id: 'profile-c1', isActive: false });
    expect(accounts['profile-c1'].isActive).toBe(false);
    expect(accounts['profile-c1'].refreshTokenHash).toBeNull();
    expect(prisma.adminActivityLog.create).toHaveBeenCalledWith({
      data: { actorId: 'user-admin1', action: 'CUSTOMER_SUSPENDED', entityType: 'CustomerProfile', entityId: 'profile-c1' },
    });
  });

  it('reactivates a suspended customer, who must sign in again', async () => {
    const accounts = base();
    accounts['profile-c2'].isActive = false;
    const { service, prisma } = setup(accounts);
    await service.setCustomerStatus('user-admin1', 'profile-c2', true);
    expect(accounts['profile-c2'].isActive).toBe(true);
    expect(prisma.adminActivityLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'CUSTOMER_REACTIVATED' }) }),
    );
  });

  it('refuses to change the status of the admin’s own account', async () => {
    const accounts = base();
    accounts['profile-admin2'].userId = 'user-admin1';
    const { service, prisma } = setup(accounts);
    await expect(service.setCustomerStatus('user-admin1', 'profile-admin2', false)).rejects.toMatchObject({
      response: { code: 'CANNOT_CHANGE_OWN_STATUS' },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('refuses to suspend another admin account through this endpoint', async () => {
    const { service, accounts, prisma } = setup(base());
    await expect(service.setCustomerStatus('user-admin1', 'profile-admin2', false)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.setCustomerStatus('user-admin1', 'profile-admin2', false)).rejects.toMatchObject({
      response: { code: 'ADMIN_ACCOUNT_PROTECTED' },
    });
    expect(accounts['profile-admin2'].isActive).toBe(true);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown profile', async () => {
    const { service } = setup(base());
    await expect(service.setCustomerStatus('user-admin1', 'missing', false)).rejects.toBeInstanceOf(NotFoundException);
  });
});
