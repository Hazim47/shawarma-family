// All money is handled as integer fils (1 JOD = 1000 fils).
// Converting from decimal strings here avoids floating-point drift in order totals.

export type Fils = number;

export class PricingError extends Error {
  constructor(message: string, readonly code: string) {
    super(message);
    this.name = 'PricingError';
  }
}

/** Parse a decimal JOD string such as "12.5" or "12.500" into fils, without floats. */
export function jodToFils(value: string | number): Fils {
  const s = typeof value === 'number' ? value.toFixed(3) : value.trim();
  if (!/^\d+(\.\d{1,3})?$/.test(s)) {
    throw new PricingError(`Invalid JOD amount: ${value}`, 'INVALID_AMOUNT');
  }
  const [whole, frac = ''] = s.split('.');
  return Number(whole) * 1000 + Number(frac.padEnd(3, '0'));
}

export function formatJod(fils: Fils): string {
  const whole = Math.floor(fils / 1000);
  const frac = String(fils % 1000).padStart(3, '0');
  return `${whole}.${frac} JOD`;
}

export interface OptionInput {
  additionalPrice: Fils;
  groupId: string;
  minSelect: number;
  maxSelect: number;
  isRequired: boolean;
  optionId: string;
}

/** Unit price of one configured item: discounted base (or base) + size delta + selected options. */
export function unitPriceFor(args: {
  basePrice: Fils;
  discountPrice?: Fils | null;
  sizeDelta?: Fils;
  options: OptionInput[];
}): Fils {
  const { basePrice, discountPrice, sizeDelta = 0, options } = args;
  if (discountPrice != null && discountPrice >= basePrice) {
    throw new PricingError('Discount price must be lower than base price', 'BAD_DISCOUNT');
  }
  const start = discountPrice ?? basePrice;
  return start + sizeDelta + options.reduce((sum, o) => sum + o.additionalPrice, 0);
}

/** Enforce required / min / max rules per customization group. */
export function validateSelections(options: OptionInput[], groups: Array<Pick<OptionInput, 'groupId' | 'minSelect' | 'maxSelect' | 'isRequired'>>): void {
  for (const g of groups) {
    const count = options.filter((o) => o.groupId === g.groupId).length;
    if (count < g.minSelect || (g.isRequired && count === 0)) {
      throw new PricingError(`Group ${g.groupId} needs at least ${Math.max(g.minSelect, g.isRequired ? 1 : 0)} selection(s)`, 'GROUP_MIN');
    }
    if (count > g.maxSelect) {
      throw new PricingError(`Group ${g.groupId} allows at most ${g.maxSelect} selection(s)`, 'GROUP_MAX');
    }
  }
}

export interface CouponInput {
  code: string;
  discountType: 'PERCENT' | 'FIXED';
  value: Fils; // PERCENT: value in thousandths of a percent (10% => 10000); FIXED: fils
  minOrderTotal: Fils;
  startsAt?: Date | null;
  endsAt?: Date | null;
  usageLimit?: number | null;
  usedCount: number;
  isActive: boolean;
}

export function couponDiscount(coupon: CouponInput, subtotal: Fils, now: Date): Fils {
  if (!coupon.isActive) throw new PricingError('Coupon is not active', 'COUPON_INACTIVE');
  if (coupon.startsAt && now < coupon.startsAt) throw new PricingError('Coupon not started', 'COUPON_NOT_STARTED');
  if (coupon.endsAt && now > coupon.endsAt) throw new PricingError('Coupon expired', 'COUPON_EXPIRED');
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
    throw new PricingError('Coupon usage limit reached', 'COUPON_EXHAUSTED');
  }
  if (subtotal < coupon.minOrderTotal) throw new PricingError('Order below coupon minimum', 'COUPON_MIN_ORDER');

  const raw =
    coupon.discountType === 'PERCENT'
      ? Math.floor((subtotal * coupon.value) / 100_000)
      : coupon.value;
  return Math.min(raw, subtotal);
}

export interface CartLineForTotals {
  unitPrice: Fils;
  quantity: number;
  /** Automatic offer discount for the whole line (already computed, already capped at line total). */
  offerDiscount?: Fils;
}

export interface TotalsInput {
  lines: CartLineForTotals[];
  orderType: 'DELIVERY' | 'PICKUP';
  deliveryFee: Fils;
  minimumOrder: Fils;
  coupon?: CouponInput | null;
  now: Date;
}

export interface Totals {
  subtotal: Fils;
  discountTotal: Fils;
  deliveryFee: Fils;
  total: Fils;
}

export function computeTotals(input: TotalsInput): Totals {
  if (input.lines.length === 0) throw new PricingError('Cart is empty', 'EMPTY_CART');
  for (const l of input.lines) {
    if (!Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > 50) {
      throw new PricingError('Quantity must be an integer between 1 and 50', 'BAD_QUANTITY');
    }
  }
  const subtotal = input.lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  if (subtotal < input.minimumOrder) {
    throw new PricingError('Order is below the minimum amount', 'MIN_ORDER');
  }
  const offerTotal = input.lines.reduce((s, l) => s + (l.offerDiscount ?? 0), 0);
  for (const l of input.lines) {
    if ((l.offerDiscount ?? 0) > l.unitPrice * l.quantity) {
      throw new PricingError('Offer discount exceeds line total', 'BAD_OFFER');
    }
  }
  // Coupons apply to what remains after automatic offers, so they never stack beyond the subtotal.
  const afterOffers = subtotal - offerTotal;
  const couponTotal = input.coupon ? couponDiscount(input.coupon, afterOffers, input.now) : 0;
  const discountTotal = offerTotal + couponTotal;
  const deliveryFee = input.orderType === 'DELIVERY' ? input.deliveryFee : 0;
  return {
    subtotal,
    discountTotal,
    deliveryFee,
    total: subtotal - discountTotal + deliveryFee,
  };
}

/** Automatic offer discount for one line: PERCENT of line total, or FIXED per line, capped at line total. */
export function lineOfferDiscount(offer: { discountType: 'PERCENT' | 'FIXED'; value: Fils }, lineTotal: Fils): Fils {
  const raw = offer.discountType === 'PERCENT' ? Math.floor((lineTotal * offer.value) / 100_000) : offer.value;
  return Math.min(raw, lineTotal);
}
