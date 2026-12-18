import { BadRequestException } from '@nestjs/common';
import { PricingError } from '@shawarma/shared';

/**
 * Runs a pricing computation and turns business-rule failures (minimum order, expired or exhausted coupon,
 * empty cart, bad quantity) into a 400 response with the rule's code. Anything else is rethrown unchanged.
 */
export function withPricingErrors<T>(compute: () => T): T {
  try {
    return compute();
  } catch (e) {
    if (e instanceof PricingError) {
      throw new BadRequestException({ code: e.code, message: e.message });
    }
    throw e;
  }
}
