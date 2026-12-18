'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Search, Bell } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { useAdminLive } from '@/providers/admin';
import { useToast } from '@/providers/toast';
import { api, ApiError } from '@/lib/api';
import { formatDate, formatJod } from '@/lib/format';
import { Badge, Button, Card, EmptyState, Field, inputClass, Modal, Skeleton, ConfirmDialog } from '@/components/ui';
import { MessageKey } from '@/i18n/messages';

interface OrderRow { id: string; orderNumber: string; status: string; orderType: string; paymentMethod: string; customerName: string; customerPhone: string; total: string; itemCount: number; createdAt: string }
interface Page<T> { items: T[]; page: number; totalPages: number; total: number }
interface OrderDetail {
  id: string; orderNumber: string; status: string; allowedNext: string[]; orderType: string; paymentMethod: string;
  customer: { name: string; phone: string; email: string | null };
  delivery: { area: string; street: string; building: string | null; apartment: string | null } | null;
  notes: string | null; internalNotes: string | null; couponCode: string | null;
  totals: { subtotal: string; discountTotal: string; deliveryFee: string; total: string };
  items: Array<{ id: string; nameAr: string; nameEn: string; sizeNameEn: string | null; quantity: number; unitPrice: string; lineTotal: string; specialInstructions: string | null; options: Array<{ nameAr: string; nameEn: string; additionalPrice: string }> }>;
  history: Array<{ from: string | null; to: string; note: string | null; at: string }>;
  createdAt: string;
}

const STATUSES = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'] as const;
const ACTION_KEY: Record<string, MessageKey> = {
  CONFIRMED: 'status.CONFIRMED', PREPARING: 'status.PREPARING', READY: 'status.READY', OUT_FOR_DELIVERY: 'status.OUT_FOR_DELIVERY', DELIVERED: 'status.DELIVERED', CANCELLED: 'status.CANCELLED',
};

export default function AdminOrdersPage() {
  return <Suspense fallback={<Skeleton className="h-96" />}><Orders /></Suspense>;
}

function Orders() {
  const { t, lang, tErr } = useLang();
  const { highlighted } = useAdminLive();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [orderType, setOrderType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const openId = params.get('open');

  const q = useMemo(() => {
    const p = new URLSearchParams({ page: String(page), pageSize: '20' });
    if (search.trim()) p.set('search', search.trim());
    if (status) p.set('status', status);
    if (orderType) p.set('orderType', orderType);
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    return p.toString();
  }, [search, status, orderType, from, to, page]);

  const list = useQuery<Page<OrderRow>, ApiError>({ queryKey: ['admin-orders', q], queryFn: () => api(`/admin/orders?${q}`), placeholderData: (prev) => prev });
  useEffect(() => setPage(1), [search, status, orderType, from, to]);

  const openOrder = (id: string | null) => {
    router.replace(id ? `${pathname}?open=${id}` : pathname, { scroll: false });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-black">{t('admin.orders')}</h1>
      </div>

      <Card className="grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-5">
        <div className="relative self-start xl:col-span-2">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" aria-hidden />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('admin.orders.search')} aria-label={t('common.search')} className={`${inputClass} ps-9`} />
        </div>
        <Field label={t('admin.orders.status')}>
          <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{t('common.all')}</option>
            {STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}` as MessageKey)}</option>)}
          </select>
        </Field>
        <Field label={t('admin.orders.type')}>
          <select className={inputClass} value={orderType} onChange={(e) => setOrderType(e.target.value)}>
            <option value="">{t('common.all')}</option>
            <option value="DELIVERY">{t('checkout.delivery')}</option>
            <option value="PICKUP">{t('checkout.pickup')}</option>
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label={t('admin.orders.from')}><input type="date" className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label={t('admin.orders.to')}><input type="date" className={inputClass} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>
      </Card>

      {list.isLoading && <Skeleton className="h-96" />}
      {list.error && <EmptyState title={tErr(list.error.code, list.error.message)} />}
      {list.data && list.data.items.length === 0 && <EmptyState title={t('admin.orders.empty')} />}

      {list.data && list.data.items.length > 0 && (
        <>
          {/* Desktop table */}
          <Card className="hidden overflow-x-auto md:block">
            <table className="w-full text-start text-sm">
              <thead className="bg-surface-2 text-xs uppercase tracking-wide text-fg-muted">
                <tr>
                  <th className="px-4 py-3 text-start">{t('admin.orders.number')}</th>
                  <th className="px-4 py-3 text-start">{t('admin.orders.customer')}</th>
                  <th className="px-4 py-3 text-start">{t('admin.orders.type')}</th>
                  <th className="px-4 py-3 text-start">{t('admin.orders.status')}</th>
                  <th className="px-4 py-3 text-start">{t('admin.orders.time')}</th>
                  <th className="px-4 py-3 text-end">{t('common.total')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.data.items.map((o) => (
                  <tr key={o.id} onClick={() => openOrder(o.id)} className={`cursor-pointer transition-colors hover:bg-surface-2 ${highlighted.has(o.id) ? 'bg-brand-50 dark:bg-brand/10' : ''}`}>
                    <td className="px-4 py-3 font-mono font-bold" dir="ltr">
                      <span className="flex items-center gap-2">{highlighted.has(o.id) && <Bell className="h-3.5 w-3.5 animate-bounce text-brand-600" aria-label={t('admin.orders.new')} />}{o.orderNumber}</span>
                    </td>
                    <td className="px-4 py-3"><div>{o.customerName}</div><div className="text-xs text-fg-muted" dir="ltr">{o.customerPhone}</div></td>
                    <td className="px-4 py-3">{o.orderType === 'DELIVERY' ? t('checkout.delivery') : t('checkout.pickup')}</td>
                    <td className="px-4 py-3"><StatusBadge status={o.status} /></td>
                    <td className="px-4 py-3 text-fg-muted">{formatDate(o.createdAt, lang)}</td>
                    <td className="px-4 py-3 text-end font-extrabold">{formatJod(o.total, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {/* Mobile cards */}
          <ul className="space-y-3 md:hidden">
            {list.data.items.map((o) => (
              <li key={o.id}>
                <button onClick={() => openOrder(o.id)} className={`w-full rounded-xl2 border border-line bg-surface p-4 text-start shadow-card ${highlighted.has(o.id) ? 'ring-2 ring-brand' : ''}`}>
                  <div className="flex justify-between gap-3"><span className="font-mono font-bold" dir="ltr">{o.orderNumber}</span><StatusBadge status={o.status} /></div>
                  <div className="mt-2 flex justify-between text-sm"><span>{o.customerName}</span><span className="font-extrabold">{formatJod(o.total, lang)}</span></div>
                </button>
              </li>
            ))}
          </ul>

          <nav className="flex items-center justify-center gap-3" aria-label={t('common.page')}>
            <Button variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{t('common.previous')}</Button>
            <span className="text-sm text-fg-muted">{t('common.page')} {page} {t('common.of')} {list.data.totalPages}</span>
            <Button variant="outline" disabled={page >= list.data.totalPages} onClick={() => setPage((p) => p + 1)}>{t('common.next')}</Button>
          </nav>
        </>
      )}

      <OrderDrawer id={openId} onClose={() => openOrder(null)} />
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const { t } = useLang();
  const tone = status === 'DELIVERED' ? 'success' : status === 'CANCELLED' ? 'danger' : status === 'PENDING' ? 'brand' : 'muted';
  return <Badge tone={tone as any}>{t(`status.${status}` as MessageKey)}</Badge>;
}

function OrderDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { t, lang, tErr } = useLang();
  const { notify } = useToast();
  const qc = useQueryClient();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const detail = useQuery<OrderDetail, ApiError>({ queryKey: ['admin-order', id], queryFn: () => api(`/admin/orders/${id}`), enabled: !!id });

  const change = useMutation({
    mutationFn: (vars: { status: string; note?: string }) => api(`/admin/orders/${id}/status`, { method: 'PATCH', body: vars }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-order', id] });
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
      qc.invalidateQueries({ queryKey: ['admin-analytics'] });
      notify(t('common.saved'), 'success');
    },
    onError: (e) => {
      notify(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC'), 'error');
      qc.invalidateQueries({ queryKey: ['admin-order', id] });
    },
  });

  const notesForm = useForm<{ internalNotes: string }>({ values: { internalNotes: detail.data?.internalNotes ?? '' } });
  const saveNotes = useMutation({
    mutationFn: (v: { internalNotes: string }) => api(`/admin/orders/${id}/internal-notes`, { method: 'PATCH', body: v }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-order', id] }); notify(t('common.saved'), 'success'); },
  });

  const o = detail.data;
  return (
    <>
      <Modal open={!!id} onClose={onClose} title={o ? o.orderNumber : t('admin.orders')} wide>
        {detail.isLoading && <Skeleton className="h-80" />}
        {o && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={o.status} />
              <Badge tone="muted">{o.orderType === 'DELIVERY' ? t('checkout.delivery') : t('checkout.pickup')}</Badge>
              <Badge tone="muted">{o.paymentMethod === 'CASH_ON_DELIVERY' ? t('checkout.cod') : t('checkout.codPickup')}</Badge>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Card className="p-4">
                <p className="mb-2 text-xs font-bold uppercase text-fg-muted">{t('admin.orders.customer')}</p>
                <p className="font-bold">{o.customer.name}</p>
                <p className="text-sm" dir="ltr">{o.customer.phone}</p>
                {o.customer.email && <p className="text-sm text-fg-muted" dir="ltr">{o.customer.email}</p>}
              </Card>
              {o.delivery && (
                <Card className="p-4">
                  <p className="mb-2 text-xs font-bold uppercase text-fg-muted">{t('admin.orders.delivery')}</p>
                  <p className="text-sm">{o.delivery.area} · {o.delivery.street}</p>
                  <p className="text-sm text-fg-muted">{[o.delivery.building, o.delivery.apartment].filter(Boolean).join(' / ')}</p>
                </Card>
              )}
            </div>

            <section className="space-y-3">
              <h3 className="font-extrabold">{t('admin.orders.breakdown')}</h3>
              <ul className="divide-y divide-line rounded-xl2 border border-line">
                {o.items.map((i) => (
                  <li key={i.id} className="flex justify-between gap-4 p-4 text-sm">
                    <div>
                      <p className="font-bold">{i.quantity} × {lang === 'ar' ? i.nameAr : i.nameEn}{i.sizeNameEn ? ` (${i.sizeNameEn})` : ''}</p>
                      {i.options.length > 0 && <p className="text-fg-muted">{i.options.map((x) => (lang === 'ar' ? x.nameAr : x.nameEn)).join('، ')}</p>}
                      {i.specialInstructions && <p className="italic text-fg-muted">“{i.specialInstructions}”</p>}
                    </div>
                    <span className="shrink-0 font-bold">{formatJod(i.lineTotal, lang)}</span>
                  </li>
                ))}
              </ul>
              <div className="space-y-1 text-sm">
                <div className="flex justify-between"><span className="text-fg-muted">{t('common.subtotal')}</span><span>{formatJod(o.totals.subtotal, lang)}</span></div>
                {Number(o.totals.discountTotal) > 0 && <div className="flex justify-between"><span className="text-fg-muted">{t('common.discount')}{o.couponCode ? ` (${o.couponCode})` : ''}</span><span>− {formatJod(o.totals.discountTotal, lang)}</span></div>}
                <div className="flex justify-between"><span className="text-fg-muted">{t('common.delivery')}</span><span>{formatJod(o.totals.deliveryFee, lang)}</span></div>
                <div className="flex justify-between pt-1 text-lg font-black"><span>{t('common.total')}</span><span>{formatJod(o.totals.total, lang)}</span></div>
              </div>
              {o.notes && <p className="rounded-lg bg-surface-2 p-3 text-sm"><span className="font-bold">{t('checkout.notes')}: </span>{o.notes}</p>}
            </section>

            <section className="space-y-3">
              <h3 className="font-extrabold">{t('admin.orders.status')}</h3>
              <div className="flex flex-wrap gap-2">
                {o.allowedNext.map((s) => (
                  <Button
                    key={s}
                    variant={s === 'CANCELLED' ? 'danger' : s === 'DELIVERED' ? 'secondary' : 'primary'}
                    loading={change.isPending && change.variables?.status === s}
                    onClick={() => (s === 'CANCELLED' ? setConfirmCancel(true) : change.mutate({ status: s }))}
                  >
                    {t(ACTION_KEY[s] ?? 'status.PENDING')}
                  </Button>
                ))}
                {o.allowedNext.length === 0 && <p className="text-sm text-fg-muted">—</p>}
              </div>
            </section>

            <section className="space-y-3">
              <h3 className="font-extrabold">{t('admin.orders.internalNotes')}</h3>
              <form onSubmit={notesForm.handleSubmit((v) => saveNotes.mutate(v))} className="space-y-2">
                <textarea rows={3} maxLength={2000} className={inputClass} {...notesForm.register('internalNotes')} />
                <Button type="submit" variant="outline" loading={saveNotes.isPending}>{t('admin.orders.saveNotes')}</Button>
              </form>
            </section>

            <section className="space-y-3">
              <h3 className="font-extrabold">{t('admin.orders.history')}</h3>
              <ol className="space-y-2 border-s-2 border-line ps-4 text-sm">
                {o.history.map((h, i) => (
                  <li key={i}>
                    <span className="font-bold">{t(`status.${h.to}` as MessageKey)}</span>
                    <span className="ms-2 text-fg-muted">{formatDate(h.at, lang)}</span>
                    {h.note && <p className="text-fg-muted">{h.note}</p>}
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
      </Modal>
      <ConfirmDialog
        open={confirmCancel}
        title={t('admin.orders.cancelConfirm')}
        body={t('admin.orders.cancelConfirm')}
        confirmLabel={t('status.CANCELLED')}
        cancelLabel={t('common.cancel')}
        busy={change.isPending}
        onClose={() => setConfirmCancel(false)}
        onConfirm={() => change.mutate({ status: 'CANCELLED' }, { onSuccess: () => setConfirmCancel(false) })}
      />
    </>
  );
}
