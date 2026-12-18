import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from '../jwt-auth.guard';
import { PrismaService } from '../../prisma/prisma.service';

const SECRET = 'x'.repeat(40);

type Row = { id: string; email: string; isActive: boolean; role: { name: string } };

function makeGuard(rows: Row[]) {
  const jwt = new JwtService({});
  const prisma = {
    user: {
      findUnique: jest.fn(async ({ where }: any) => rows.find((r) => r.id === where.id) ?? null),
    },
  };
  const guard = new JwtAuthGuard(jwt, prisma as unknown as PrismaService);
  return { guard, jwt, prisma };
}

function ctxWith(authorization?: string) {
  const req: any = { headers: authorization ? { authorization } : {} };
  const ctx = { switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext;
  return { ctx, req };
}

async function accessToken(jwt: JwtService, sub: string, role: string, type = 'access') {
  return jwt.signAsync({ sub, email: 'u@example.com', role, type }, { secret: SECRET, expiresIn: '5m' });
}

beforeAll(() => {
  process.env.JWT_ACCESS_SECRET = SECRET;
});

describe('JwtAuthGuard: authorization comes from the database, not the token', () => {
  const active = (role: string): Row => ({ id: 'u1', email: 'u@example.com', isActive: true, role: { name: role } });

  it('accepts an active user and attaches the role stored in the database', async () => {
    const { guard, jwt } = makeGuard([active('CUSTOMER')]);
    // The token claims ADMIN, but the account is a CUSTOMER now (demoted).
    const token = await accessToken(jwt, 'u1', 'ADMIN');
    const { ctx, req } = ctxWith(`Bearer ${token}`);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.user).toEqual({ id: 'u1', role: 'CUSTOMER', email: 'u@example.com' });
  });

  it('rejects a suspended user even though the token is still valid', async () => {
    const { guard, jwt } = makeGuard([{ ...active('ADMIN'), isActive: false }]);
    const token = await accessToken(jwt, 'u1', 'ADMIN');
    const { ctx } = ctxWith(`Bearer ${token}`);
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({ response: { code: 'SESSION_REVOKED' } });
  });

  it('rejects a token whose account was deleted', async () => {
    const { guard, jwt } = makeGuard([]);
    const token = await accessToken(jwt, 'u1', 'CUSTOMER');
    const { ctx } = ctxWith(`Bearer ${token}`);
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a refresh-type token presented as an access token', async () => {
    const { guard, jwt, prisma } = makeGuard([active('ADMIN')]);
    const token = await accessToken(jwt, 'u1', 'ADMIN', 'refresh');
    const { ctx } = ctxWith(`Bearer ${token}`);
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({ response: { code: 'TOKEN_INVALID' } });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejects a missing header without touching the database', async () => {
    const { guard, prisma } = makeGuard([active('ADMIN')]);
    const { ctx } = ctxWith();
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({ response: { code: 'UNAUTHENTICATED' } });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejects a token signed with another secret', async () => {
    const { guard } = makeGuard([active('ADMIN')]);
    const forged = await new JwtService({}).signAsync({ sub: 'u1', role: 'ADMIN', type: 'access' }, { secret: 'y'.repeat(40) });
    const { ctx } = ctxWith(`Bearer ${forged}`);
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({ response: { code: 'TOKEN_INVALID' } });
  });
});
