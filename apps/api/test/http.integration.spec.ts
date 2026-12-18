/**
 * HTTP integration tests: real NestJS pipes, filters, guards, controllers and JWT signing.
 * PrismaService is replaced by an in-memory fake. This checks the HTTP contract and wiring,
 * NOT the SQL, migrations, transactions or constraints, which need a PostgreSQL run.
 */
process.env.JWT_ACCESS_SECRET = 'a'.repeat(40);
process.env.JWT_REFRESH_SECRET = 'r'.repeat(40);

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { AuthModule } from '../src/modules/auth/auth.module';
import { CustomersModule } from '../src/modules/customers/customers.module';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { PrismaModule } from '../src/common/prisma/prisma.module';
import { AppJwtModule } from '../src/common/jwt/jwt.module';

const PASSWORD = 'correct-horse-1';
const LOGIN_STATUS = 200; // the login route declares @HttpCode(OK)

const profile = { id: 'p1', userId: 'cust-1', fullName: 'Customer One', phone: '0790000000', addresses: [], user: { email: 'c@example.com' } };

function fakePrisma() {
  const users = [
    {
      id: 'cust-1', email: 'c@example.com', passwordHash: bcrypt.hashSync(PASSWORD, 4), isActive: true,
      refreshTokenHash: null as string | null, role: { name: 'CUSTOMER' },
      customerProfile: { fullName: 'Customer One', phone: '0790000000' },
    },
    {
      // A real admin account, so the 403 test checks the role stored in the database.
      id: 'admin-1', email: 'admin@example.com', passwordHash: bcrypt.hashSync(PASSWORD, 4), isActive: true,
      refreshTokenHash: null as string | null, role: { name: 'ADMIN' }, customerProfile: null,
    },
  ];
  const find = (where: any) => users.find((u) => u.id === where.id || u.email === where.email) ?? null;
  return {
    user: {
      findUnique: async ({ where }: any) => {
        const u = find(where);
        return u ? { ...u } : null;
      },
      update: async ({ where, data }: any) => {
        const u = users.find((x) => x.id === where.id)!;
        Object.assign(u, data);
        return { ...u };
      },
      updateMany: async ({ where, data }: any) => {
        const u = users.find((x) => x.id === where.id);
        if (!u) return { count: 0 };
        if ('refreshTokenHash' in where && u.refreshTokenHash !== where.refreshTokenHash) return { count: 0 };
        Object.assign(u, data);
        return { count: 1 };
      },
    },
    customerProfile: {
      findUnique: async () => profile,
      findUniqueOrThrow: async () => profile,
    },
  };
}

describe('HTTP contract (integration with fake Prisma)', () => {
  let app: INestApplication;
  let jwt: JwtService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [PrismaModule, AppJwtModule, AuthModule, CustomersModule] })
      .overrideProvider(PrismaService)
      .useValue(fakePrisma())
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    jwt = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  const base = () => '/api/v1';

  it('rejects an invalid login body with 400 and a field-level details list', async () => {
    const res = await request(app.getHttpServer()).post(`${base()}/auth/login`).send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ statusCode: 400, message: 'Validation failed' });
    expect(Array.isArray(res.body.details)).toBe(true);
  });

  it('rejects unknown fields (forbidNonWhitelisted) with 400', async () => {
    const res = await request(app.getHttpServer())
      .post(`${base()}/auth/login`)
      .send({ email: 'c@example.com', password: PASSWORD, isAdmin: true });
    expect(res.status).toBe(400);
  });

  it('logs in, returns an access token, and sets the refresh cookie as httpOnly', async () => {
    const res = await request(app.getHttpServer())
      .post(`${base()}/auth/login`)
      .send({ email: 'c@example.com', password: PASSWORD });
    expect(res.status).toBe(LOGIN_STATUS);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.refreshToken).toBeUndefined();
    const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('sf_refresh='));
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/HttpOnly/i);
  });

  it('returns 401 UNAUTHENTICATED for a protected route without a token', async () => {
    const res = await request(app.getHttpServer()).get(`${base()}/customers/me`);
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
  });

  it('returns 401 TOKEN_INVALID for a tampered token', async () => {
    const res = await request(app.getHttpServer())
      .get(`${base()}/customers/me`)
      .set('Authorization', 'Bearer abc.def.ghi');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('TOKEN_INVALID');
  });

  it('returns 403 when an ADMIN token is used on a CUSTOMER-only route', async () => {
    const adminToken = await jwt.signAsync(
      { sub: 'admin-1', email: 'admin@example.com', role: 'ADMIN', type: 'access' },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: '5m' },
    );
    const res = await request(app.getHttpServer()).get(`${base()}/customers/me`).set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(403);
  });

  it('serves the profile to the customer who owns the token', async () => {
    const token = await jwt.signAsync(
      { sub: 'cust-1', email: 'c@example.com', role: 'CUSTOMER', type: 'access' },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: '5m' },
    );
    const res = await request(app.getHttpServer()).get(`${base()}/customers/me`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
  });

  it('refresh with no cookie returns 401 NO_REFRESH', async () => {
    const res = await request(app.getHttpServer()).post(`${base()}/auth/refresh`);
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('NO_REFRESH');
  });
});
