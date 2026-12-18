/** Normalize phone to digits only (keeps leading country code). Used for order tracking lookups. */
export function normalizePhone(input: string): string {
  return input.replace(/[^\d]/g, '');
}
