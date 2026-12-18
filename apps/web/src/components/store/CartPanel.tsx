'use client';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { useCart, CartItem } from '@/providers/cart';
import { useToast } from '@/providers/toast';
import { formatJod, pick } from '@/lib/format';
import { ApiError } from '@/lib/api';
import { Button, EmptyState, LinkButton } from '../ui';
import { ShoppingBag } from 'lucide-react';

/** Shared cart view used by the drawer and the /cart page. Line totals come from the server. */
export function CartPanel({ onNavigate }: { onNavigate?: () => void }) {
  const { t, lang, tErr } = useLang();
  const { cart, isLoading, error, updateItem, removeItem } = useCart();
  const { notify } = useToast();

  const onError = (e: unknown) => notify(e instanceof ApiError ? tErr(e.code, e.message) : t('cart.updateFailed'), 'error');

  if (isLoading) return <p className="py-10 text-center text-fg-muted">{t('common.loading')}</p>;

  // A 409 CART_ITEM_UNAVAILABLE means one line can no longer be priced; the page offers removal.
  const unavailableId = error?.code === 'CART_ITEM_UNAVAILABLE' ? (error.details as { cartItemId?: string } | undefined)?.cartItemId : undefined;

  if (!cart || cart.items.length === 0) {
    return (
      <EmptyState
        icon={<ShoppingBag className="h-10 w-10" />}
        title={t('cart.empty')}
        body={t('cart.emptyCta')}
        action={<LinkButton href="/menu" onClick={onNavigate}>{t('common.exploreMenu')}</LinkButton>}
      />
    );
  }

  return (
    <div className="space-y-4">
      {error && error.code === 'CART_ITEM_UNAVAILABLE' && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{t('cart.unavailableNotice')}</div>
      )}
      <ul className="space-y-3">
        {cart.items.map((item: CartItem) => {
          const name = pick(item, 'name', lang);
          const size = item.sizeNameEn ? (lang === 'ar' ? item.sizeNameAr : item.sizeNameEn) : null;
          const opts = item.options.map((o) => (lang === 'ar' ? o.nameAr : o.nameEn)).join('، ');
          const isBroken = unavailableId === item.id;
          return (
            <li key={item.id} className={`rounded-xl2 border p-4 ${isBroken ? 'border-red-400' : 'border-line'} bg-surface`}>
              <div className="flex justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold">{name}</p>
                  {(size || opts) && <p className="text-xs text-fg-muted">{[size, opts].filter(Boolean).join(' · ')}</p>}
                  {item.specialInstructions && <p className="mt-1 text-xs italic text-fg-muted">“{item.specialInstructions}”</p>}
                </div>
                <p className="shrink-0 font-extrabold">{formatJod(item.lineTotal, lang)}</p>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <div className="flex items-center gap-2" role="group" aria-label={t('common.quantity')}>
                  <button
                    aria-label="−"
                    className="grid h-9 w-9 place-items-center rounded-full border border-line hover:border-brand disabled:opacity-40"
                    disabled={item.quantity <= 1}
                    onClick={() => updateItem(item.id, { quantity: item.quantity - 1 }).catch(onError)}
                  ><Minus className="h-4 w-4" /></button>
                  <span className="w-8 text-center font-bold tabular-nums" aria-live="polite">{item.quantity}</span>
                  <button
                    aria-label="+"
                    className="grid h-9 w-9 place-items-center rounded-full border border-line hover:border-brand"
                    onClick={() => updateItem(item.id, { quantity: item.quantity + 1 }).catch(onError)}
                  ><Plus className="h-4 w-4" /></button>
                </div>
                <button onClick={() => removeItem(item.id).catch(onError)} className="flex items-center gap-1.5 text-sm font-semibold text-red-600 hover:underline">
                  <Trash2 className="h-4 w-4" aria-hidden /> {t('cart.remove')}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center justify-between border-t border-line pt-4 text-lg font-extrabold">
        <span>{t('common.subtotal')}</span>
        <span>{formatJod(cart.subtotal, lang)}</span>
      </div>
    </div>
  );
}
