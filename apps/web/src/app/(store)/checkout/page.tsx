'use client';
import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bike, Store, Banknote, Tag } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { useCart } from '@/providers/cart';
import { useToast } from '@/providers/toast';
import { api, ApiError } from '@/lib/api';
import { formatJod } from '@/lib/format';
import { useSettings } from '@/lib/queries';
import { Button, Card, Field, inputClass, Skeleton, EmptyState, LinkButton } from '@/components/ui';

interface Quote {
  lines: Array<{ cartItemId: string; nameAr: string; nameEn: string; quantity: number; unitPrice: string; lineTotal: string; offerDiscount: string }>;
  isOpen: boolean;
  closedMessage: { ar: string | null; en: string | null } | null;
  couponApplied: boolean;
  totals: { subtotal: string; discountTotal: string; deliveryFee: string; total: string };
}

interface FormValues {
  fullName: string;
  phone: string;
  orderType: 'DELIVERY' | 'PICKUP';
  area: string;
  street: string;
  building: string;
  apartment: string;
  notes: string;
  couponCode: string;
}

const PHONE = /^\+?[0-9]{7,15}$/;

export default function CheckoutPage() {
  const { t, lang, tErr } = useLang();
  const router = useRouter();
  const qc = useQueryClient();
  const { token, cart, count, error: cartError, setDrawerOpen } = useCart();
  const { notify } = useToast();
  const { data: settings } = useSettings();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState<string>('');
  // One key per checkout attempt: a double-click or network retry cannot create two orders.
  const idemKey = useRef<string>(typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.random()}`);

  const schema = useMemo(
    () =>
      z
        .object({
          fullName: z.string().trim().min(2, t('checkout.minLength')).max(80),
          phone: z.string().trim().regex(PHONE, t('checkout.phoneInvalid')),
          orderType: z.enum(['DELIVERY', 'PICKUP']),
          area: z.string().trim().max(80),
          street: z.string().trim().max(200),
          building: z.string().trim().max(60),
          apartment: z.string().trim().max(60),
          notes: z.string().trim().max(500),
          couponCode: z.string().trim().max(40),
        })
        .superRefine((v, ctx) => {
          if (v.orderType === 'DELIVERY') {
            if (v.area.length < 2) ctx.addIssue({ code: 'custom', path: ['area'], message: t('checkout.minLength') });
            if (v.street.length < 3) ctx.addIssue({ code: 'custom', path: ['street'], message: t('checkout.addressRequired') });
          }
        }),
    [t],
  );

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { fullName: '', phone: '', orderType: 'DELIVERY', area: '', street: '', building: '', apartment: '', notes: '', couponCode: '' },
  });
  const orderType = form.watch('orderType');

  // Server-side quote is the only source of displayed totals.
  const quote = useQuery<Quote, ApiError>({
    queryKey: ['quote', token, orderType, appliedCoupon, cart?.itemCount],
    enabled: !!token && (cart?.items.length ?? 0) > 0,
    queryFn: () => api<Quote>('/orders/quote', { method: 'POST', body: { cartToken: token!, orderType, couponCode: appliedCoupon || undefined }, auth: false }),
    retry: false,
  });

  const couponError = quote.error && appliedCoupon ? tErr(quote.error.code, quote.error.message) : null;

  const onSubmit = form.handleSubmit(async (v) => {
    setSubmitError(null);
    try {
      const body = {
        cartToken: token!,
        idempotencyKey: idemKey.current,
        customer: { fullName: v.fullName, phone: v.phone },
        orderType: v.orderType,
        paymentMethod: v.orderType === 'DELIVERY' ? 'CASH_ON_DELIVERY' : 'CASH_ON_PICKUP',
        address: v.orderType === 'DELIVERY' ? { area: v.area, street: v.street, building: v.building || undefined, apartment: v.apartment || undefined } : undefined,
        notes: v.notes || undefined,
        couponCode: appliedCoupon || undefined,
      };
      const order = await api<{ orderNumber: string; id: string }>('/orders', { method: 'POST', body, auth: false });
      try {
        sessionStorage.setItem('sf_last_order', JSON.stringify({ orderNumber: order.orderNumber, phone: v.phone }));
      } catch {}
      await qc.invalidateQueries({ queryKey: ['cart'] });
      setDrawerOpen(false);
      router.push(`/checkout/success?n=${encodeURIComponent(order.orderNumber)}`);
    } catch (e) {
      const msg = e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC');
      setSubmitError(msg);
      notify(msg, 'error');
    }
  });

  if (cartError && cartError.code === 'CART_ITEM_UNAVAILABLE') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <EmptyState title={t('cart.unavailableNotice')} action={<LinkButton href="/cart" variant="outline">{t('cart.viewCart')}</LinkButton>} />
      </div>
    );
  }
  if (!token || count === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <EmptyState title={t('checkout.emptyCart')} action={<LinkButton href="/menu">{t('common.exploreMenu')}</LinkButton>} />
      </div>
    );
  }

  const closed = quote.data && !quote.data.isOpen;
  const fieldErr = form.formState.errors;
  const minOrder = settings?.minimumOrder ?? '0';
  const belowMin = quote.data ? Number(quote.data.totals.subtotal) < Number(minOrder) : false;
  const canSubmit = !!quote.data && !closed && !belowMin && !form.formState.isSubmitting;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="mb-8 text-4xl font-black tracking-tight">{t('checkout.title')}</h1>
      <div className="grid gap-8 lg:grid-cols-5">
        <form onSubmit={onSubmit} noValidate className="space-y-6 lg:col-span-3">
          <Card className="space-y-5 p-6">
            <Field label={t('checkout.fullName')} error={fieldErr.fullName?.message}>
              <input autoComplete="name" className={inputClass} {...form.register('fullName')} />
            </Field>
            <Field label={t('checkout.phone')} error={fieldErr.phone?.message} hint={t('checkout.phoneHint')}>
              <input type="tel" dir="ltr" autoComplete="tel" className={inputClass} {...form.register('phone')} />
            </Field>
          </Card>

          <Card className="space-y-5 p-6">
            <fieldset className="space-y-3">
              <legend className="mb-2 text-sm font-bold">{t('checkout.orderType')}</legend>
              <Controller
                control={form.control}
                name="orderType"
                render={({ field }) => (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {([['DELIVERY', Bike, 'checkout.delivery'], ['PICKUP', Store, 'checkout.pickup']] as const).map(([val, Icon, key]) => (
                      <label key={val} className={`flex cursor-pointer items-center gap-3 rounded-xl2 border p-4 font-bold transition-all ${field.value === val ? 'border-brand bg-brand-50 shadow-glow dark:bg-brand/10' : 'border-line hover:border-brand'}`}>
                        <input type="radio" className="sr-only" value={val} checked={field.value === val} onChange={() => field.onChange(val)} />
                        <Icon className="h-5 w-5" aria-hidden /> {t(key)}
                      </label>
                    ))}
                  </div>
                )}
              />
            </fieldset>

            <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-4 text-sm">
              <Banknote className="h-5 w-5 shrink-0" aria-hidden />
              <span className="font-semibold">{t('checkout.payment')}: {orderType === 'DELIVERY' ? t('checkout.cod') : t('checkout.codPickup')}</span>
            </div>
            <p className="text-xs text-fg-muted">{t('checkout.futurePayment')}</p>

            {orderType === 'DELIVERY' && (
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={t('checkout.area')} error={fieldErr.area?.message}><input className={inputClass} {...form.register('area')} /></Field>
                <Field label={t('checkout.street')} error={fieldErr.street?.message}><input className={inputClass} {...form.register('street')} /></Field>
                <Field label={t('checkout.building')}><input className={inputClass} {...form.register('building')} /></Field>
                <Field label={t('checkout.apartment')}><input className={inputClass} {...form.register('apartment')} /></Field>
              </div>
            )}

            <Field label={t('checkout.notes')}>
              <textarea rows={2} maxLength={500} className={inputClass} {...form.register('notes')} />
            </Field>
          </Card>

          <Card className="p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <Field label={t('checkout.coupon')} error={couponError ?? undefined}>
                <input dir="ltr" className={`${inputClass} uppercase`} {...form.register('couponCode')} />
              </Field>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  const code = form.getValues('couponCode').trim();
                  setAppliedCoupon(code);
                }}
              >
                <Tag className="h-4 w-4" aria-hidden /> {t('checkout.applyCoupon')}
              </Button>
            </div>
            {quote.data?.couponApplied && <p className="mt-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">{t('checkout.couponApplied')}</p>}
          </Card>

          {submitError && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-800 dark:bg-red-950 dark:text-red-200">{submitError}</p>}
          <Button type="submit" block loading={form.formState.isSubmitting} disabled={!canSubmit} className="py-4 text-base">
            {form.formState.isSubmitting ? t('checkout.placing') : t('checkout.placeOrder')}
          </Button>
        </form>

        <aside className="lg:col-span-2">
          <Card className="sticky top-24 space-y-4 p-6">
            <h2 className="text-xl font-extrabold">{t('checkout.summary')}</h2>
            {quote.isLoading && <Skeleton className="h-40" />}
            {quote.data && (
              <ul className="space-y-2 text-sm">
                {quote.data.lines.map((l) => (
                  <li key={l.cartItemId} className="flex justify-between gap-3">
                    <span>{l.quantity} × {lang === 'ar' ? l.nameAr : l.nameEn}</span>
                    <span className="shrink-0">{formatJod(l.lineTotal, lang)}</span>
                  </li>
                ))}
              </ul>
            )}
            {quote.data && (
              <div className="space-y-2 border-t border-line pt-4 text-sm">
                <Row label={t('common.subtotal')} value={formatJod(quote.data.totals.subtotal, lang)} />
                {Number(quote.data.totals.discountTotal) > 0 && <Row label={t('common.discount')} value={`− ${formatJod(quote.data.totals.discountTotal, lang)}`} />}
                <Row label={t('common.delivery')} value={formatJod(quote.data.totals.deliveryFee, lang)} />
                <Row label={t('common.total')} value={formatJod(quote.data.totals.total, lang)} strong />
              </div>
            )}
            {closed && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700 dark:bg-red-950 dark:text-red-200">{lang === 'ar' ? quote.data?.closedMessage?.ar ?? t('checkout.closed') : quote.data?.closedMessage?.en ?? t('checkout.closed')}</p>}
            {belowMin && <p role="alert" className="text-sm font-semibold text-red-600">{t('checkout.minOrder')}: {formatJod(minOrder, lang)}</p>}
            {quote.isError && <p role="alert" className="text-sm text-red-600">{tErr(quote.error.code, quote.error.message)}</p>}
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? 'pt-2 text-lg font-extrabold' : 'text-fg-muted'}`}>
      <span>{label}</span>
      <span className={strong ? 'text-fg' : ''}>{value}</span>
    </div>
  );
}
