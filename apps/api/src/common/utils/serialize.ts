import type { DecimalLike } from './money';

/** Money leaves the API as a 3-decimal string so clients never parse floats. */
export const money = (v: DecimalLike | null | undefined): string | null =>
  v == null ? null : v.toFixed(3);
