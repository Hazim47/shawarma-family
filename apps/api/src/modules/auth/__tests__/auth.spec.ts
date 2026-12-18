/**
 * Logic tests for AuthService with an in-memory user store and the real JWT library.
 * They check refresh-token rotation, reuse detection and race handling in code.
 * They do NOT prove the database behaviour: the conditional updateMany is exercised against a fake here.
 */
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuthService } from '../auth.service';

process.env.JWT_ACCESS_SECRET = 'a'.repeat(40);
process.env.JWT_REFRESH_SECRET = 'r'.repeat(40);

type Row = {
  id: string; email: string; passwordHash: string; isActive: boolean;
  refreshTokenHash: string | null; role: { name: string };
};

function setup(initial?: Partial<Row>) {
  const row: Row = {
    id: 'u1', email: 'a@b.co', passwordHash: bcrypt.hashSync('correct-horse-1', 4),
    isActive: true, refreshTokenHash: null, role: { name: 'CUSTOMER' }, ...initial,
  };
  const prisma = {
    user: {
      findUnique: jest.fn(async ({ where }: any) => {
        const match = where.id === row.id || where.email === row.email;
        return match ? { ...row } : null;
      }),
      update: jest.fn(async ({ data }: any) => Object.assign(row, data)),
      updateMany: jest.fn(async ({ where, data }: any) => {
        if (where.id !== row.id) return { count: 0 };
        if ('refreshTokenHash' in where && row.refreshTokenHash !== where.refreshTokenHash) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      }),
    },
  };
  const jwt = new JwtService({});
  const service = new AuthService(prisma as any, jwt);
  return { service, row, prisma };
}

describe('AuthService refresh tokens (logic, in-memory store)', () => {
  it('issues a pair on login and stores only the refresh hash', async () => {
    const { service, row } = setup();
    const res = await service.login({ email: 'a@b.co', password: 'correct-horse-1' } as any);
    expect(res.accessToken).toBeTruthy();
    expect(row.refreshTokenHash).toBeTruthy();
    expect(row.refreshTokenHash).not.toContain(res.refreshToken);
  });

  it('rejects a wrong password with the same error as an unknown email', async () => {
    const { service } = setup();
    await expect(service.login({ email: 'a@b.co', password: 'nope-nope-nope' } as any))
      .rejects.toMatchObject({ response: { code: 'INVALID_CREDENTIALS' } });
    await expect(service.login({ email: 'x@y.co', password: 'nope-nope-nope' } as any))
      .rejects.toMatchObject({ response: { code: 'INVALID_CREDENTIALS' } });
  });

  it('rotates: a valid refresh token returns a new pair and the old token stops working', async () => {
    const { service } = setup();
    const first = await service.login({ email: 'a@b.co', password: 'correct-horse-1' } as any);
    const second = await service.refresh(first.refreshToken);
    expect(second.refreshToken).not.toBe(first.refreshToken);
    await expect(service.refresh(first.refreshToken)).rejects.toMatchObject({ response: { code: 'REFRESH_REVOKED' } });
  });

  it('reuse of a rotated token revokes the session, including the newest token', async () => {
    const { service, row } = setup();
    const first = await service.login({ email: 'a@b.co', password: 'correct-horse-1' } as any);
    const second = await service.refresh(first.refreshToken);
    await expect(service.refresh(first.refreshToken)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(row.refreshTokenHash).toBeNull();
    await expect(service.refresh(second.refreshToken)).rejects.toMatchObject({ response: { code: 'REFRESH_REVOKED' } });
  });

  it('two concurrent refreshes with the same token: exactly one succeeds', async () => {
    const { service } = setup();
    const first = await service.login({ email: 'a@b.co', password: 'correct-horse-1' } as any);
    const results = await Promise.allSettled([service.refresh(first.refreshToken), service.refresh(first.refreshToken)]);
    const ok = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r) => r.status === 'rejected');
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
  });

  it('rejects a missing or malformed refresh token without touching the store', async () => {
    const { service, prisma } = setup();
    await expect(service.refresh(undefined)).rejects.toMatchObject({ response: { code: 'NO_REFRESH' } });
    await expect(service.refresh('not-a-jwt')).rejects.toMatchObject({ response: { code: 'REFRESH_INVALID' } });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('logout clears the stored hash so the refresh token can no longer be used', async () => {
    const { service, row } = setup();
    const first = await service.login({ email: 'a@b.co', password: 'correct-horse-1' } as any);
    await service.logout('u1');
    expect(row.refreshTokenHash).toBeNull();
    await expect(service.refresh(first.refreshToken)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
