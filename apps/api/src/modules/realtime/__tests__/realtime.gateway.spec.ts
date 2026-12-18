import { JwtService } from '@nestjs/jwt';
import { ADMIN_RECHECK_MS, RealtimeGateway, SUBSCRIBE_MAX_ATTEMPTS, SUBSCRIBE_WINDOW_MS } from '../realtime.gateway';

const SECRET = 'r'.repeat(40);

type Row = { id: string; isActive: boolean; role: { name: string } };

function setup(rows: Row[], opts: { orders?: Array<{ id: string; orderNumber: string; trackingPhone: string }> } = {}) {
  const jwt = new JwtService({});
  const prisma = {
    user: {
      findUnique: jest.fn(async ({ where }: any) => {
        const r = rows.find((x) => x.id === where.id);
        return r ? { isActive: r.isActive, role: r.role } : null;
      }),
    },
    order: {
      findUnique: jest.fn(async ({ where }: any) => (opts.orders ?? []).find((o) => o.orderNumber === where.orderNumber) ?? null),
    },
  };
  const realtime = { attach: jest.fn() };
  const gateway = new RealtimeGateway(realtime as any, jwt, prisma as any);
  return { gateway, jwt, prisma };
}

function fakeSocket(auth?: unknown) {
  const socket: any = {
    handshake: { auth },
    data: {},
    connected: true,
    join: jest.fn(async () => undefined),
    emit: jest.fn(),
    disconnect: jest.fn(() => {
      socket.connected = false;
    }),
  };
  return socket;
}

async function tokenFor(jwt: JwtService, sub: string, opts: { type?: string; expiresIn?: string } = {}) {
  return jwt.signAsync({ sub, email: 'x@example.com', role: 'ADMIN', type: opts.type ?? 'access' }, { secret: SECRET, expiresIn: opts.expiresIn ?? '15m' });
}

beforeAll(() => {
  process.env.JWT_ACCESS_SECRET = SECRET;
});

beforeEach(() => {
  // Fake only the timers the gateway uses. JWT signing and verification rely on nextTick and setImmediate.
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Realtime admin room', () => {
  const admin: Row = { id: 'a1', isActive: true, role: { name: 'ADMIN' } };

  it('lets an active admin join the admins room', async () => {
    const { gateway, jwt } = setup([admin]);
    const socket = fakeSocket({ token: await tokenFor(jwt, 'a1') });
    await gateway.handleConnection(socket);
    expect(socket.join).toHaveBeenCalledWith('admins');
    gateway.handleDisconnect(socket);
  });

  it('leaves an anonymous customer socket out of the admins room', async () => {
    const { gateway } = setup([admin]);
    const socket = fakeSocket({});
    await gateway.handleConnection(socket);
    expect(socket.join).not.toHaveBeenCalled();
    expect(socket.disconnect).not.toHaveBeenCalled();
  });

  it('disconnects a socket that presents an invalid token', async () => {
    const { gateway } = setup([admin]);
    const socket = fakeSocket({ token: 'not-a-jwt' });
    await gateway.handleConnection(socket);
    expect(socket.join).not.toHaveBeenCalled();
    expect(socket.emit).toHaveBeenCalledWith('auth:error', { code: 'TOKEN_INVALID' });
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it('refuses a refresh token used as a socket token', async () => {
    const { gateway, jwt } = setup([admin]);
    const socket = fakeSocket({ token: await tokenFor(jwt, 'a1', { type: 'refresh' }) });
    await gateway.handleConnection(socket);
    expect(socket.join).not.toHaveBeenCalled();
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it('refuses a valid token whose account is a CUSTOMER in the database (demoted)', async () => {
    const { gateway, jwt } = setup([{ id: 'a1', isActive: true, role: { name: 'CUSTOMER' } }]);
    // The token still claims ADMIN; the database is the source of truth.
    const socket = fakeSocket({ token: await tokenFor(jwt, 'a1') });
    await gateway.handleConnection(socket);
    expect(socket.join).not.toHaveBeenCalled();
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it('drops the admin socket when the token expires', async () => {
    const { gateway, jwt } = setup([admin]);
    const socket = fakeSocket({ token: await tokenFor(jwt, 'a1', { expiresIn: '2s' }) });
    await gateway.handleConnection(socket);
    expect(socket.join).toHaveBeenCalledWith('admins');
    jest.advanceTimersByTime(2_500);
    expect(socket.emit).toHaveBeenCalledWith('auth:error', { code: 'TOKEN_EXPIRED' });
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it('drops the admin socket within one recheck window after the account is suspended', async () => {
    const rows: Row[] = [admin];
    const { gateway, jwt } = setup(rows);
    const socket = fakeSocket({ token: await tokenFor(jwt, 'a1') });
    await gateway.handleConnection(socket);
    rows[0].isActive = false;
    jest.advanceTimersByTime(ADMIN_RECHECK_MS);
    for (let i = 0; i < 20; i++) await Promise.resolve(); // let the async recheck settle
    expect(socket.emit).toHaveBeenCalledWith('auth:error', { code: 'SESSION_REVOKED' });
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it('stops timers when the socket disconnects, so nothing runs afterwards', async () => {
    const { gateway, jwt, prisma } = setup([admin]);
    const socket = fakeSocket({ token: await tokenFor(jwt, 'a1') });
    await gateway.handleConnection(socket);
    gateway.handleDisconnect(socket);
    const callsBefore = prisma.user.findUnique.mock.calls.length;
    jest.advanceTimersByTime(ADMIN_RECHECK_MS * 5);
    expect(prisma.user.findUnique.mock.calls.length).toBe(callsBefore);
  });
});

describe('order:subscribe', () => {
  const order = { id: 'o1', orderNumber: 'SF-260608-4821', trackingPhone: '0790000000' };

  it('joins the order room with the right number and phone', async () => {
    const { gateway } = setup([], { orders: [order] });
    const socket = fakeSocket();
    await expect(gateway.subscribe(socket, { orderNumber: 'sf-260608-4821', phone: '079 000 0000' })).resolves.toEqual({ ok: true });
    expect(socket.join).toHaveBeenCalledWith('order:o1');
  });

  it('answers the same way for a wrong phone and a missing order', async () => {
    const { gateway } = setup([], { orders: [order] });
    const socket = fakeSocket();
    await expect(gateway.subscribe(socket, { orderNumber: 'SF-260608-4821', phone: '0700000000' })).resolves.toEqual({ ok: false });
    await expect(gateway.subscribe(socket, { orderNumber: 'SF-260608-9999', phone: '0790000000' })).resolves.toEqual({ ok: false });
    expect(socket.join).not.toHaveBeenCalled();
  });

  it('rejects malformed input without querying the database', async () => {
    const { gateway, prisma } = setup([], { orders: [order] });
    const socket = fakeSocket();
    await gateway.subscribe(socket, { orderNumber: "' OR 1=1 --", phone: '0790000000' });
    await gateway.subscribe(socket, { orderNumber: 'SF-260608-4821', phone: '12' });
    await gateway.subscribe(socket, { orderNumber: 42 as any, phone: { $ne: null } as any });
    expect(prisma.order.findUnique).not.toHaveBeenCalled();
  });

  it('limits attempts per connection, then recovers after the window', async () => {
    const { gateway, prisma } = setup([], { orders: [order] });
    const socket = fakeSocket();
    const attempt = { orderNumber: 'SF-260608-0000', phone: '0790000000' };
    for (let i = 0; i < SUBSCRIBE_MAX_ATTEMPTS; i++) {
      await expect(gateway.subscribe(socket, attempt)).resolves.toEqual({ ok: false });
    }
    await expect(gateway.subscribe(socket, attempt)).resolves.toEqual({ ok: false, code: 'RATE_LIMITED' });
    expect(prisma.order.findUnique).toHaveBeenCalledTimes(SUBSCRIBE_MAX_ATTEMPTS);

    jest.advanceTimersByTime(SUBSCRIBE_WINDOW_MS + 1);
    await expect(gateway.subscribe(socket, attempt)).resolves.toEqual({ ok: false });
  });

  it('keeps the limit per connection, so one client cannot throttle another', async () => {
    const { gateway } = setup([], { orders: [order] });
    const busy = fakeSocket();
    const other = fakeSocket();
    for (let i = 0; i < SUBSCRIBE_MAX_ATTEMPTS + 1; i++) {
      await gateway.subscribe(busy, { orderNumber: 'SF-260608-0000', phone: '0790000000' });
    }
    await expect(gateway.subscribe(other, { orderNumber: 'SF-260608-4821', phone: '0790000000' })).resolves.toEqual({ ok: true });
  });
});
