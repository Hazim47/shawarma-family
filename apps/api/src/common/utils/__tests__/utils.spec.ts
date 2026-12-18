import { normalizePhone } from '../phone';
import { generateOrderNumber } from '../order-number';
import { slugify } from '../slug';
import { filsToDecimalString } from '../money';

describe('phone normalization (used for order tracking lookups)', () => {
  it('keeps digits only', () => {
    expect(normalizePhone('+962 79-123 4567')).toBe('962791234567');
    expect(normalizePhone('(079) 123-4567')).toBe('0791234567');
  });
  it('treats the same number written differently as equal', () => {
    expect(normalizePhone('+962 79 123 4567')).toBe(normalizePhone('+962791234567'));
  });
});

describe('order numbers', () => {
  it('has the SF-YYMMDD-NNNN shape, using the UTC date', () => {
    const n = generateOrderNumber(new Date('2026-06-08T10:00:00Z'));
    expect(n).toMatch(/^SF-260608-\d{4}$/);
  });
});

describe('slugify', () => {
  it('produces url-safe slugs and keeps Arabic letters', () => {
    expect(slugify('Chicken Shawarma!')).toBe('chicken-shawarma');
    expect(slugify('  شاورما دجاج  ')).toBe('شاورما-دجاج');
  });
  it('never returns an empty slug', () => {
    expect(slugify('!!!').startsWith('item-')).toBe(true);
  });
});

describe('fils formatting', () => {
  it('renders three decimals without floating point', () => {
    expect(filsToDecimalString(12500)).toBe('12.500');
    expect(filsToDecimalString(5)).toBe('0.005');
    expect(filsToDecimalString(0)).toBe('0.000');
  });
});

import { decimalToFils } from '../money';

describe('decimalToFils', () => {
  it('converts a Decimal-like JOD value to fils exactly', () => {
    const dec = { toFixed: (d: number) => (12.5).toFixed(d) };
    expect(decimalToFils(dec)).toBe(12500);
    expect(decimalToFils('0.005')).toBe(5);
    expect(decimalToFils(3)).toBe(3000);
  });
});
