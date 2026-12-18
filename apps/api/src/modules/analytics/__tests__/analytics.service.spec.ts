import { AnalyticsService, startOfLocalDay } from '../analytics.service';

/** A Decimal stand-in that supports the one method the money helpers use. In-memory only, not a database test. */
const dec = (v: string) => ({ toFixed: (d: number) => Number(v).toFixed(d) });

describe('startOfLocalDay (Asia/Amman, UTC+3)', () => {
  it('uses the local calendar day, not the UTC day', () => {
    // 01:30 on 10 Dec in Amman is still 10 Dec locally, although UTC is still 9 Dec.
    expect(startOfLocalDay(new Date('2026-12-09T22:30:00Z')).toISOString()).toBe('2026-12-09T21:00:00.000Z');
  });

  it('keeps 23:30 local time on the previous local day', () => {
    // 20:30 UTC on 9 Dec is 23:30 on 9 Dec in Amman.
    expect(startOfLocalDay(new Date('2026-12-09T20:30:00Z')).toISOString()).toBe('2026-12-08T21:00:00.000Z');
  });
});

describe('AnalyticsService.overview (in-memory fake, not a database test)', () => {
  function fakePrisma(orders: Array<{ createdAt: Date; total: string; status: string }>) {
    const dispatch = {
      count: async () => 0,
      aggregate: async () => ({ _sum: { total: dec('0') } }),
      groupBy: async (args: any) => (args.by?.[0] === 'status' ? [{ status: 'DELIVERED', _count: { _all: 2 } }] : []),
      findMany: async (args: any) => {
        if (args.orderBy) return [];
        return orders.filter((o) => o.status !== 'CANCELLED').map((o) => ({ createdAt: o.createdAt, total: dec(o.total) }));
      },
    };
    return {
      order: dispatch,
      orderItem: dispatch,
      product: dispatch,
      $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
    };
  }

  it('sums a day in integer fils, so 0.100 + 0.200 is exactly 0.300', async () => {
    const day = new Date();
    const service = new AnalyticsService(
      fakePrisma([
        { createdAt: day, total: '0.100', status: 'DELIVERED' },
        { createdAt: day, total: '0.200', status: 'PENDING' },
        { createdAt: day, total: '9.000', status: 'CANCELLED' },
      ]) as any,
    );
    const result = await service.overview();
    const today = result.salesChart.find((d) => d.total !== '0.000');
    expect(today?.total).toBe('0.300');
  });

  it('returns three-decimal JOD strings and a 14-day chart', async () => {
    const service = new AnalyticsService(fakePrisma([]) as any);
    const result = await service.overview();
    expect(result.salesChart).toHaveLength(14);
    expect(result.totals.revenue).toBe('0.000');
    expect(result.statusStats).toEqual([{ status: 'DELIVERED', count: 2 }]);
  });
});
