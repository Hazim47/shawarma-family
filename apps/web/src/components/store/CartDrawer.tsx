'use client';
import { useLang } from '@/providers/lang';
import { useCart } from '@/providers/cart';
import { Modal, LinkButton } from '../ui';
import { CartPanel } from './CartPanel';
import { checkoutGate } from '@/lib/checkout-gate';
import { useSettings } from '@/lib/queries';
import { filsToJodString, formatJod } from '@/lib/format';

export function CartDrawer() {
  const { t, lang } = useLang();
  const { drawerOpen, setDrawerOpen, count, error, cart } = useCart();
  const { data: settings } = useSettings();
  const gate = checkoutGate(cart, settings, error);
  const close = () => setDrawerOpen(false);
  return (
    <Modal open={drawerOpen} onClose={close} title={t('cart.drawerTitle')}>
      <CartPanel onNavigate={close} />
      {count > 0 && (
        <div className="mt-6 space-y-3">
          {gate.shortfallFils > 0 && <p role="status" className="rounded-xl bg-brand/15 px-4 py-3 text-sm font-bold">{t('cart.belowMinimum', { amount: formatJod(filsToJodString(gate.shortfallFils), lang) })}</p>}
          <div className="flex flex-col gap-2 sm:flex-row">
          <LinkButton href="/cart" variant="outline" block className="flex-1" onClick={close}>{t('cart.viewCart')}</LinkButton>
          <LinkButton href="/checkout" block className="flex-1" disabled={gate.blocked} onClick={close}>{t('cart.checkout')}</LinkButton>
          </div>
        </div>
      )}
    </Modal>
  );
}
