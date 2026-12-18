/**
 * Logic tests for AdminOrdersService.changeStatus using an in-memory fake of the Prisma calls it makes.
 * These verify the state machine and side effects in code. They are NOT database tests:
 * the real conditional UPDATE, unique constraints and transactions need a PostgreSQL run (see README).
 */
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { AdminOrdersService } from '../admin-orders.service';

type Row = { id: string; status: string; orderType: 'DELIVERY' | 'PICKUP'; orderNumber: string };

function makeFakes(initial: Row[]) {
  const rows = new Map(initial.map((r) => [r.id, { ...r }]));
  const history: unknown[] = [];
  const notes: unknown[] = [];
  const tx = {
    order: {
      updateMany: jest.fn(async ({ where, data }: any) => {
        const r = rows.get(where.id);
        if (!r || (where.status && r.status !== where.status)) return { count: 0 };
        Object.assign(r, data);
        return { count: 1 };
      }),
      findUniqueOrThrow: jest.fn(async ({ where }: any) => ({ ...rows.get(where.id) })),
    },
    orderStatusHistory: { create: jest.fn(async ({ data }: any) => { history.push(data); return data; }) },
  };
  const prisma = {
    order: {
      findUnique: jest.fn(async ({ where }: any) => (rows.has(where.id) ? { ...rows.get(where.id) } : null)),
    },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  const realtime = { emitOrder: jest.fn(), emitAdmin: jest.fn() };
  const notifications = {
    createInTx: jest.fn(async (_tx: unknown, input: unknown) => { notes.push(input); return input; }),
  };
  const service = new AdminOrdersService(prisma as any, realtime as any, notifications as any);
  return { service, rows, history, notes, realtime, notifications };
}

describe('AdminOrdersService.changeStatus (logic, in-memory fake)', () => {
  it('moves a pending order to confirmed and records history with the actor', async () => {
    const f = makeFakes([{ id: 'o1', status: 'PENDING', orderType: 'PICKUP', orderNumber: 'SF-260608-0001' }]);
    const res = await f.service.changeStatus('o1', 'CONFIRMED', 'admin-1', '  on the way  ');
    expect(res).toEqual({ id: 'o1', status: 'CONFIRMED' });
    expect(f.history[0]).toMatchObject({ orderId: 'o1', fromStatus: 'PENDING', toStatus: 'CONFIRMED', changedById: 'admin-1', note: 'on the way' });
  });

  it('rejects a transition that is not in the table (PENDING -> DELIVERED)', async () => {
    const f = makeFakes([{ id: 'o1', status: 'PENDING', orderType: 'PICKUP', orderNumber: 'SF-1' }]);
    await expect(f.service.changeStatus('o1', 'DELIVERED', 'a')).rejects.toBeInstanceOf(BadRequestException);
    expect(f.rows.get('o1')!.status).toBe('PENDING');
  });

  it('never leaves a terminal state', async () => {
    const f = makeFakes([{ id: 'o1', status: 'DELIVERED', orderType: 'PICKUP', orderNumber: 'SF-1' }]);
    await expect(f.service.changeStatus('o1', 'CANCELLED', 'a')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('blocks pickup orders from going out for delivery', async () => {
    const f = makeFakes([{ id: 'o1', status: 'READY', orderType: 'PICKUP', orderNumber: 'SF-1' }]);
    await expect(f.service.changeStatus('o1', 'OUT_FOR_DELIVERY', 'a')).rejects.toMatchObject({ response: { code: 'INVALID_TRANSITION' } });
  });

  it('forces delivery orders through OUT_FOR_DELIVERY before DELIVERED', async () => {
    const f = makeFakes([{ id: 'o1', status: 'READY', orderType: 'DELIVERY', orderNumber: 'SF-1' }]);
    await expect(f.service.changeStatus('o1', 'DELIVERED', 'a')).rejects.toMatchObject({ response: { code: 'INVALID_TRANSITION' } });
    await f.service.changeStatus('o1', 'OUT_FOR_DELIVERY', 'a');
    await expect(f.service.changeStatus('o1', 'DELIVERED', 'a')).resolves.toEqual({ id: 'o1', status: 'DELIVERED' });
  });

  it('creates a cancellation notification and emits realtime events on cancel', async () => {
    const f = makeFakes([{ id: 'o1', status: 'CONFIRMED', orderType: 'PICKUP', orderNumber: 'SF-9' }]);
    await f.service.changeStatus('o1', 'CANCELLED', 'a');
    expect(f.notes[0]).toMatchObject({ type: 'ORDER_CANCELLED', orderId: 'o1' });
    expect(f.realtime.emitOrder).toHaveBeenCalledWith('o1', expect.objectContaining({ status: 'CANCELLED' }));
    expect(f.realtime.emitAdmin).toHaveBeenCalledWith('order:status', expect.objectContaining({ id: 'o1' }));
  });

  it('reports a conflict when the status changed concurrently (conditional update finds no row)', async () => {
    const f = makeFakes([{ id: 'o1', status: 'PENDING', orderType: 'PICKUP', orderNumber: 'SF-1' }]);
    // Simulate another request moving the order between our read and our conditional update.
    f.service['prisma'].$transaction = jest.fn(async (fn: any) => {
      f.rows.get('o1')!.status = 'CANCELLED';
      return fn({ order: { updateMany: async () => ({ count: 0 }) }, orderStatusHistory: { create: async () => ({}) } });
    });
    await expect(f.service.changeStatus('o1', 'CONFIRMED', 'a')).rejects.toBeInstanceOf(ConflictException);
  });

  it('returns 404 for an unknown order', async () => {
    const f = makeFakes([]);
    await expect(f.service.changeStatus('missing', 'CONFIRMED', 'a')).rejects.toBeInstanceOf(NotFoundException);
  });
});
