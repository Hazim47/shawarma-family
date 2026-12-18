'use client';
import { useLang } from '@/providers/lang';
import { useCart } from '@/providers/cart';
import { CartPanel } from '@/components/store/CartPanel';
import { Button, Card, LinkButton } from '@/components/ui';
import { filsToJodString, formatJod } from '@/lib/format';
import { checkoutGate } from '@/lib/checkout-gate';
import { useSettings } from '@/lib/queries';

export default function CartPage() {
  const { t, lang } = useLang();
  const { count, cart, error, clear } = useCart();
  const { data: settings } = useSettings();
  const gate = checkoutGate(cart, settings, error);
  const blocked = gate.blocked;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-4xl font-black tracking-tight">{t('cart.title')}</h1>
        {count > 0 && <Button variant="ghost" onClick={() => clear()}>{t('cart.remove')}</Button>}
      </div>
      <CartPanel />
      {cart && cart.items.length > 0 && (
        <Card className="space-y-3 p-5 text-sm">
          <div className="flex justify-between"><span className="text-fg-muted">{t('common.subtotal')}</span><span>{formatJod(cart.subtotal, lang)}</span></div>
          {settings && <div className="flex justify-between"><span className="text-fg-muted">{t('checkout.delivery')}</span><span>{formatJod(settings.deliveryFee, lang)}</span></div>}
          <p className="text-xs text-fg-muted">{t('checkout.minOrder')}: {settings ? formatJod(settings.minimumOrder, lang) : ''}</p>
          {gate.shortfallFils > 0 && <p role="status" className="rounded-xl bg-brand/15 px-4 py-3 text-sm font-bold">{t('cart.belowMinimum', { amount: formatJod(filsToJodString(gate.shortfallFils), lang) })}</p>}
          <div className="pt-2">
            <LinkButton href="/checkout" block disabled={blocked}>{t('cart.checkout')}</LinkButton>
          </div>
        </Card>
      )}
    </div>
  );
}
