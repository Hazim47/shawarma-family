import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lineOfferDiscount, jodToFils, formatJod, unitPriceFor, validateSelections, computeTotals, couponDiscount, PricingError, CouponInput } from '../src/pricing';

const NOW = new Date('2026-06-01T12:00:00Z');
const coupon = (over: Partial<CouponInput> = {}): CouponInput => ({
  code: 'SAVE10', discountType: 'PERCENT', value: 10_000, minOrderTotal: 0,
  usedCount: 0, usageLimit: null, isActive: true, startsAt: null, endsAt: null, ...over,
});

test('jodToFils parses decimal strings exactly', () => {
  assert.equal(jodToFils('12.5'), 12500);
  assert.equal(jodToFils('0.105'), 105);
  assert.equal(jodToFils('3'), 3000);
  assert.equal(jodToFils(0.1 + 0.2), 300); // float artefacts are rounded to 3 places, not leaked
  assert.throws(() => jodToFils('1.2345'), PricingError);
  assert.throws(() => jodToFils('-1'), PricingError);
});

test('formatJod renders three decimals', () => {
  assert.equal(formatJod(12500), '12.500 JOD');
  assert.equal(formatJod(5), '0.005 JOD');
});

test('unit price uses discount, size delta and options', () => {
  const price = unitPriceFor({
    basePrice: 4000, discountPrice: 3500, sizeDelta: 1000,
    options: [{ optionId: 'o1', groupId: 'g1', additionalPrice: 500, minSelect: 0, maxSelect: 3, isRequired: false }],
  });
  assert.equal(price, 3500 + 1000 + 500);
});

test('discount price must be below base price', () => {
  assert.throws(() => unitPriceFor({ basePrice: 4000, discountPrice: 4000, options: [] }), /lower than base/);
});

test('required and max selection rules are enforced', () => {
  const groups = [{ groupId: 'sauces', minSelect: 1, maxSelect: 2, isRequired: true }];
  assert.throws(() => validateSelections([], groups), /at least 1/);
  assert.throws(() => validateSelections(
    ['a', 'b', 'c'].map((id) => ({ optionId: id, groupId: 'sauces', additionalPrice: 0, minSelect: 0, maxSelect: 0, isRequired: false })), groups), /at most 2/);
  validateSelections([{ optionId: 'a', groupId: 'sauces', additionalPrice: 0, minSelect: 0, maxSelect: 0, isRequired: false }], groups);
});

test('percent coupon discount is floored in fils', () => {
  // 25.000 JOD at 10% => 2.500 JOD off
  assert.equal(couponDiscount(coupon(), 25000, NOW), 2500);
  // 0.333 JOD at 10% => floor(33.3) = 33 fils
  assert.equal(couponDiscount(coupon(), 333, NOW), 33);
});

test('fixed coupon never exceeds subtotal', () => {
  assert.equal(couponDiscount(coupon({ discountType: 'FIXED', value: 5000 }), 3000, NOW), 3000);
});

test('coupon rules: inactive, expired, not started, exhausted, minimum', () => {
  assert.throws(() => couponDiscount(coupon({ isActive: false }), 5000, NOW), /not active/);
  assert.throws(() => couponDiscount(coupon({ endsAt: new Date('2026-01-01') }), 5000, NOW), /expired/);
  assert.throws(() => couponDiscount(coupon({ startsAt: new Date('2027-01-01') }), 5000, NOW), /not started/);
  assert.throws(() => couponDiscount(coupon({ usageLimit: 5, usedCount: 5 }), 5000, NOW), /usage limit/);
  assert.throws(() => couponDiscount(coupon({ minOrderTotal: 10000 }), 5000, NOW), /minimum/);
});

test('totals: subtotal, coupon, delivery fee for delivery orders', () => {
  const t = computeTotals({
    lines: [{ unitPrice: 4000, quantity: 2 }, { unitPrice: 1500, quantity: 1 }],
    orderType: 'DELIVERY', deliveryFee: 1000, minimumOrder: 5000, coupon: coupon(), now: NOW,
  });
  assert.deepEqual(t, { subtotal: 9500, discountTotal: 950, deliveryFee: 1000, total: 9550 });
});

test('totals: pickup has no delivery fee', () => {
  const t = computeTotals({
    lines: [{ unitPrice: 4000, quantity: 1 }], orderType: 'PICKUP', deliveryFee: 1000, minimumOrder: 0, now: NOW,
  });
  assert.equal(t.deliveryFee, 0);
  assert.equal(t.total, 4000);
});

test('totals: rejects empty cart, bad quantity, and below-minimum orders', () => {
  assert.throws(() => computeTotals({ lines: [], orderType: 'PICKUP', deliveryFee: 0, minimumOrder: 0, now: NOW }), /empty/);
  assert.throws(() => computeTotals({ lines: [{ unitPrice: 1000, quantity: 0 }], orderType: 'PICKUP', deliveryFee: 0, minimumOrder: 0, now: NOW }), /Quantity/);
  assert.throws(() => computeTotals({ lines: [{ unitPrice: 1000, quantity: 1 }], orderType: 'DELIVERY', deliveryFee: 0, minimumOrder: 2000, now: NOW }), /minimum/);
});

test('automatic offers reduce subtotal before coupon, and never exceed line totals', () => {
  assert.equal(lineOfferDiscount({ discountType: 'PERCENT', value: 20_000 }, 4000), 800);
  assert.equal(lineOfferDiscount({ discountType: 'FIXED', value: 5000 }, 4000), 4000);
  const t = computeTotals({
    lines: [{ unitPrice: 4000, quantity: 2, offerDiscount: 800 }, { unitPrice: 1000, quantity: 1 }],
    orderType: 'PICKUP', deliveryFee: 0, minimumOrder: 0, coupon: coupon({ value: 10_000 }), now: NOW,
  });
  // subtotal 9000, offer 800, after offers 8200, coupon 10% of 8200 = 820
  assert.deepEqual(t, { subtotal: 9000, discountTotal: 1620, deliveryFee: 0, total: 7380 });
  assert.throws(() => computeTotals({
    lines: [{ unitPrice: 1000, quantity: 1, offerDiscount: 2000 }], orderType: 'PICKUP', deliveryFee: 0, minimumOrder: 0, now: NOW,
  }), /exceeds line total/);
});
