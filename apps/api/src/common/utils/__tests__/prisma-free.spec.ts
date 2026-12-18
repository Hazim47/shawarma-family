// Pricing rules the API relies on, exercised through @shawarma/shared (no database needed).
import { computeTotals, validateSelections, PricingError } from '@shawarma/shared';

const now = new Date('2026-06-08T10:00:00Z');
const base = { orderType: 'PICKUP' as const, deliveryFee: 1000, minimumOrder: 0, now };

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof PricingError ? e.code : 'UNEXPECTED';
  }
  return undefined;
}

describe('computeTotals', () => {
  it('sums unit price times quantity, in fils, without floating point drift', () => {
    const t = computeTotals({ ...base, lines: [{ unitPrice: 1500, quantity: 3 }] });
    expect(t).toEqual({ subtotal: 4500, discountTotal: 0, deliveryFee: 0, total: 4500 });
  });

  it('adds the delivery fee only for DELIVERY orders', () => {
    const lines = [{ unitPrice: 2000, quantity: 1 }];
    expect(computeTotals({ ...base, lines, orderType: 'DELIVERY' }).total).toBe(3000);
    expect(computeTotals({ ...base, lines, orderType: 'PICKUP' }).total).toBe(2000);
  });

  it('applies automatic offers per line before coupons', () => {
    const t = computeTotals({
      ...base,
      lines: [{ unitPrice: 5000, quantity: 2, offerDiscount: 1000 }],
      coupon: { code: 'X', discountType: 'FIXED', value: 500, isActive: true, minOrderTotal: 0, usageLimit: null, usedCount: 0 },
    });
    expect(t.subtotal).toBe(10000);
    expect(t.discountTotal).toBe(1500);
    expect(t.total).toBe(8500);
  });

  it('never lets a coupon push the total below zero', () => {
    const t = computeTotals({
      ...base,
      lines: [{ unitPrice: 1000, quantity: 1 }],
      coupon: { code: 'BIG', discountType: 'FIXED', value: 9000, isActive: true, minOrderTotal: 0, usageLimit: null, usedCount: 0 },
    });
    expect(t.total).toBeGreaterThanOrEqual(0);
    expect(t.discountTotal).toBeLessThanOrEqual(t.subtotal);
  });

  it('rejects an empty cart with EMPTY_CART', () => {
    expect(codeOf(() => computeTotals({ ...base, lines: [] }))).toBe('EMPTY_CART');
  });

  it('rejects quantities outside 1..50', () => {
    expect(codeOf(() => computeTotals({ ...base, lines: [{ unitPrice: 100, quantity: 0 }] }))).toBe('BAD_QUANTITY');
    expect(codeOf(() => computeTotals({ ...base, lines: [{ unitPrice: 100, quantity: 51 }] }))).toBe('BAD_QUANTITY');
  });

  it('enforces the minimum order amount', () => {
    expect(codeOf(() => computeTotals({ ...base, minimumOrder: 5000, lines: [{ unitPrice: 4000, quantity: 1 }] }))).toBe('MIN_ORDER');
  });

  it('rejects an offer larger than its line', () => {
    expect(codeOf(() => computeTotals({ ...base, lines: [{ unitPrice: 1000, quantity: 1, offerDiscount: 2000 }] }))).toBe('BAD_OFFER');
  });
});

describe('validateSelections', () => {
  it('requires at least one selection for a required group', () => {
    expect(codeOf(() => validateSelections([], [{ groupId: 'g', minSelect: 0, maxSelect: 1, isRequired: true }]))).toBe('GROUP_MIN');
  });

  it('accepts a required group with exactly one selection', () => {
    const opts = [{ groupId: 'g', optionId: 'o1' } as never];
    expect(codeOf(() => validateSelections(opts, [{ groupId: 'g', minSelect: 0, maxSelect: 1, isRequired: true }]))).toBeUndefined();
  });

  it('rejects more selections than the group allows', () => {
    const opts = [{ groupId: 'g', optionId: 'a' }, { groupId: 'g', optionId: 'b' }] as never[];
    expect(codeOf(() => validateSelections(opts, [{ groupId: 'g', minSelect: 0, maxSelect: 1, isRequired: false }]))).toBe('GROUP_MAX');
  });
});
