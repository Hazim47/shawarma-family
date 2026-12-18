import { describe, it, expect } from 'vitest';
import { filsToJodString, formatJod, pick, toFilsStr } from './format';

describe('formatJod', () => {
  it('keeps three decimals and groups thousands in English', () => {
    expect(formatJod('1234.500', 'en')).toBe('1,234.500 JOD');
  });
  it('does not group thousands in Arabic (digits are shown as given)', () => {
    expect(formatJod('1234.500', 'ar')).toBe('1234.500 JOD');
  });
  it('pads missing decimals and handles numbers', () => {
    expect(formatJod('5', 'en')).toBe('5.000 JOD');
    expect(formatJod(2.5, 'en')).toBe('2.500 JOD');
  });
  it('returns an empty string for missing values', () => {
    expect(formatJod(null)).toBe('');
    expect(formatJod(undefined)).toBe('');
    expect(formatJod('')).toBe('');
  });
});

describe('pick', () => {
  const p = { nameAr: 'شاورما', nameEn: 'Shawarma' };
  it('returns the field for the active language', () => {
    expect(pick(p, 'name', 'ar')).toBe('شاورما');
    expect(pick(p, 'name', 'en')).toBe('Shawarma');
  });
  it('returns an empty string instead of "undefined"', () => {
    expect(pick({ nameEn: 'x' } as { nameEn: string; nameAr?: string }, 'name', 'ar')).toBe('');
  });
});

describe('toFilsStr', () => {
  it('converts a 3-decimal JOD string to fils exactly', () => {
    expect(toFilsStr('12.500')).toBe(12500);
    expect(toFilsStr('0.005')).toBe(5);
    expect(toFilsStr('7')).toBe(7000);
  });
  it('adds a line total exactly with no floating point drift', () => {
    expect(toFilsStr('0.100') + toFilsStr('0.200')).toBe(300);
  });
});

describe('filsToJodString', () => {
  it('turns integer fils into a 3-decimal JOD string', () => {
    expect(filsToJodString(2500)).toBe('2.500');
    expect(filsToJodString(5)).toBe('0.005');
    expect(filsToJodString(12000)).toBe('12.000');
  });
  it('round-trips with toFilsStr', () => {
    expect(filsToJodString(toFilsStr('10.500'))).toBe('10.500');
  });
  it('formats a price button correctly when combined with formatJod', () => {
    expect(formatJod(filsToJodString(2500), 'en')).toBe('2.500 JOD');
  });
});
