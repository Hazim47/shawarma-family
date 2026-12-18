import { jodToFils, Fils } from '@shawarma/shared';

/** Structural type so this helper does not need the generated Prisma client (Prisma.Decimal satisfies it). */
export type DecimalLike = { toFixed(digits: number): string };

/** Prisma Decimal (JOD) -> integer fils, without float drift. */
export function decimalToFils(value: DecimalLike | number | string): Fils {
  const s = typeof value === 'object' ? value.toFixed(3) : String(value);
  return jodToFils(s);
}

/** Integer fils -> Prisma-compatible decimal string with 3 places. */
export function filsToDecimalString(fils: Fils): string {
  const whole = Math.floor(fils / 1000);
  return `${whole}.${String(fils % 1000).padStart(3, '0')}`;
}

/** Fils -> JSON number of JOD for API responses (kept as strings to avoid float issues). */
export function filsToJod(fils: Fils): string {
  return filsToDecimalString(fils);
}
