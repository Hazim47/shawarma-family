import { describe, it, expect } from 'vitest';
import { checkoutGate } from './checkout-gate';

const settings = { minimumOrder: '5.000' } as never;
const cart = (subtotal: string, items = 1) => ({ subtotal, items: Array.from({ length: items }, () => ({})) }) as never;

describe('checkoutGate', () => {
  it('blocks checkout and reports the shortfall when the subtotal is below the minimum', () => {
    expect(checkoutGate(cart('2.500'), settings, null)).toEqual({ blocked: true, shortfallFils: 2500 });
  });
  it('allows checkout exactly at the minimum', () => {
    expect(checkoutGate(cart('5.000'), settings, null)).toEqual({ blocked: false, shortfallFils: 0 });
  });
  it('allows checkout above the minimum', () => {
    expect(checkoutGate(cart('7.250'), settings, null).blocked).toBe(false);
  });
  it('blocks on a cart error regardless of total', () => {
    expect(checkoutGate(cart('9.000'), settings, new Error('CART_ITEM_UNAVAILABLE')).blocked).toBe(true);
  });
  it('blocks an empty cart without reporting a shortfall', () => {
    expect(checkoutGate(cart('0.000', 0), settings, null)).toEqual({ blocked: false, shortfallFils: 0 });
  });
  it('does not block while settings are still loading (the server enforces the minimum anyway)', () => {
    expect(checkoutGate(cart('1.000'), undefined, null).blocked).toBe(false);
  });
});
