import { toFilsStr } from './format';
import type { Cart } from '@/providers/cart';
import type { Settings } from './queries';

export interface CheckoutGate {
  /** True when the visitor must not continue to checkout yet. */
  blocked: boolean;
  /** Fils still needed to reach the minimum order (0 when the minimum is met). */
  shortfallFils: number;
}

/** One rule for the cart page and the cart drawer: a cart error or a subtotal below the minimum blocks checkout. */
export function checkoutGate(cart: Cart | null | undefined, settings: Settings | null | undefined, error: unknown): CheckoutGate {
  if (error || !cart || cart.items.length === 0) return { blocked: !!error, shortfallFils: 0 };
  if (!settings) return { blocked: false, shortfallFils: 0 };
  const shortfallFils = Math.max(0, toFilsStr(settings.minimumOrder) - toFilsStr(cart.subtotal));
  return { blocked: shortfallFils > 0, shortfallFils };
}
