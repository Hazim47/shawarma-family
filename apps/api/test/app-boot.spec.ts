/**
 * Boots the REAL AppModule (every feature module, guards, gateway, throttler) with PrismaService
 * replaced by a stub. Proves dependency injection resolves across the whole application.
 * It does not touch a database.
 */
process.env.JWT_ACCESS_SECRET = 'a'.repeat(40);
process.env.JWT_REFRESH_SECRET = 'r'.repeat(40);
process.env.WEB_ORIGIN = 'http://localhost:3000';

import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';

describe('AppModule boots with all feature modules', () => {
  let app: INestApplication;

  beforeAll(async () => {
    // Plain object (no Proxy: Nest probes `then` and a Proxy would make it look like a pending promise).
    // Any table access throws, so an accidental database call fails loudly instead of passing silently.
    const unexpected = (name: string) => () => {
      throw new Error(`Unexpected database access in boot test: ${name}`);
    };
    const stub = {
      $connect: async () => undefined,
      $disconnect: async () => undefined,
      $transaction: unexpected('$transaction'),
      onModuleInit: async () => undefined,
      onModuleDestroy: async () => undefined,
      enableShutdownHooks: () => undefined,
    };
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(stub)
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  }, 60000);

  afterAll(async () => {
    await app?.close();
  }, 30000);

  it('resolves every controller and guard (dependency graph is complete)', () => {
    expect(app).toBeDefined();
  });

  it('registers the public categories route (not 404; the stub database is not called in this test)', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/categories');
    expect(res.status).not.toBe(404);
  });

  it('protected admin route rejects anonymous callers before reaching the database', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/admin/orders');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
  });
});
