import { BadRequestException } from '@nestjs/common';
import { PricingError, computeTotals } from '@shawarma/shared';
import { withPricingErrors } from '../pricing-errors';

const now = new Date('2026-06-08T10:00:00Z');
const base = { orderType: 'PICKUP' as const, deliveryFee: 1000, minimumOrder: 5000, now };

describe('withPricingErrors (business-rule failures become 400 with the rule code)', () => {
  it('minimum order -> 400 MIN_ORDER', () => {
    try {
      withPricingErrors(() => computeTotals({ ...base, lines: [{ unitPrice: 2500, quantity: 1 }] }));
      throw new Error('expected a throw');
    } catch (e) {
      expect(e).toBeInstanceOf(BadRequestException);
      expect((e as BadRequestException).getResponse()).toMatchObject({ code: 'MIN_ORDER' });
    }
  });

  it('expired coupon -> 400 COUPON_EXPIRED', () => {
    const coupon = { code: 'OLD', discountType: 'FIXED' as const, value: 500, isActive: true, minOrderTotal: 0, usageLimit: null, usedCount: 0, endsAt: new Date('2026-01-01T00:00:00Z') };
    try {
      withPricingErrors(() => computeTotals({ ...base, minimumOrder: 0, lines: [{ unitPrice: 9000, quantity: 1 }], coupon }));
      throw new Error('expected a throw');
    } catch (e) {
      expect((e as BadRequestException).getResponse()).toMatchObject({ code: 'COUPON_EXPIRED' });
    }
  });

  it('exhausted coupon -> 400 COUPON_EXHAUSTED', () => {
    const coupon = { code: 'ONCE', discountType: 'FIXED' as const, value: 500, isActive: true, minOrderTotal: 0, usageLimit: 1, usedCount: 1 };
    try {
      withPricingErrors(() => computeTotals({ ...base, minimumOrder: 0, lines: [{ unitPrice: 9000, quantity: 1 }], coupon }));
      throw new Error('expected a throw');
    } catch (e) {
      expect((e as BadRequestException).getResponse()).toMatchObject({ code: 'COUPON_EXHAUSTED' });
    }
  });

  it('returns the value unchanged when there is no error', () => {
    const t = withPricingErrors(() => computeTotals({ ...base, minimumOrder: 0, lines: [{ unitPrice: 1000, quantity: 2 }] }));
    expect(t.total).toBe(2000);
  });

  it('rethrows non-pricing errors unchanged (they stay 500, not hidden as 400)', () => {
    const boom = new Error('database down');
    expect(() => withPricingErrors(() => { throw boom; })).toThrow(boom);
    expect(new PricingError('x', 'Y')).toBeInstanceOf(PricingError);
  });
});
