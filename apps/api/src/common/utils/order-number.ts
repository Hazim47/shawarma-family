import { randomInt } from 'crypto';

/** Human-friendly unique order number, e.g. SF-260608-4821. Uniqueness is enforced by the DB unique index; callers retry on conflict. */
export function generateOrderNumber(now: Date = new Date()): string {
  const yy = String(now.getUTCFullYear()).slice(2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  return `SF-${yy}${mm}${dd}-${randomInt(1000, 10000)}`;
}
