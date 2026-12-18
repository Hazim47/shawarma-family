'use client';
import { useState, useMemo, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { useToast } from '@/providers/toast';
import { api, ApiError } from '@/lib/api';
import { formatDate, formatJod } from '@/lib/format';
import { Button, Card, EmptyState, Modal, Skeleton, inputClass, Badge } from '@/components/ui';
import { MessageKey } from '@/i18n/messages';

interface CustomerRow { id: string; fullName: string; phone: string; email: string; registeredAt: string; totalOrders: number; totalSpending: string }
interface Paged<T> { items: T[]; total: number; page: number; pageSize: number }
interface CustomerDetail {
  id: string; fullName: string; phone: string; email: string; registeredAt: string; isActive: boolean;
  addresses: Array<{ id: string; area: string; street: string; building: string | null }>;
  orders: Array<{ id: string; orderNumber: string; status: string; total: string; createdAt: string }>;
}

export default function AdminCustomersPage() {
  const { t, lang, tErr } = useLang();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => { const id = setTimeout(() => setDebounced(search.trim()), 300); return () => clearTimeout(id); }, [search]);
  useEffect(() => setPage(1), [debounced]);

  const q = useMemo(() => new URLSearchParams({ page: String(page), pageSize: '20', ...(debounced ? { search: debounced } : {}) }).toString(), [debounced, page]);
  const list = useQuery<Paged<CustomerRow>, ApiError>({ queryKey: ['admin-customers', q], queryFn: () => api(`/admin/customers?${q}`), placeholderData: (p) => p });
  const detail = useQuery<CustomerDetail, ApiError>({ queryKey: ['admin-customer', openId], queryFn: () => api(`/admin/customers/${openId}`), enabled: !!openId });
  const totalPages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;
  const qc = useQueryClient();
  const { notify } = useToast();
  const setStatus = useMutation<unknown, ApiError, boolean>({
    mutationFn: (isActive) => api(`/admin/customers/${openId}/status`, { method: 'PATCH', body: { isActive } }),
    onSuccess: (_, isActive) => {
      notify(t(isActive ? 'admin.customers.reactivate' : 'admin.customers.suspend'), 'success');
      qc.invalidateQueries({ queryKey: ['admin-customer', openId] });
      qc.invalidateQueries({ queryKey: ['admin-customers'] });
    },
    onError: (e) => notify(tErr(e.code, e.message), 'error'),
  });
  const toggleStatus = () => {
    if (!detail.data) return;
    if (detail.data.isActive && !window.confirm(t('admin.customers.confirmSuspend'))) return;
    setStatus.mutate(!detail.data.isActive);
  };

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-black">{t('admin.customers')}</h1>
      <Card className="p-4">
        <div className="relative self-start">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" aria-hidden />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('admin.customers.search')} aria-label={t('common.search')} className={`${inputClass} ps-9`} />
        </div>
      </Card>
      {list.isLoading && <Skeleton className="h-80" />}
      {list.data && list.data.items.length === 0 && <EmptyState title={t('common.empty')} />}
      {list.data && list.data.items.length > 0 && (
        <>
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-2 text-xs uppercase tracking-wide text-fg-muted">
                <tr>
                  <th className="px-4 py-3 text-start">{t('checkout.fullName')}</th>
                  <th className="px-4 py-3 text-start">{t('checkout.phone')}</th>
                  <th className="px-4 py-3 text-start">{t('admin.customers.registered')}</th>
                  <th className="px-4 py-3 text-end">{t('admin.customers.orders')}</th>
                  <th className="px-4 py-3 text-end">{t('admin.customers.spend')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.data.items.map((c) => (
                  <tr key={c.id} onClick={() => setOpenId(c.id)} className="cursor-pointer hover:bg-surface-2">
                    <td className="px-4 py-3 font-bold">{c.fullName}<div className="text-xs font-normal text-fg-muted" dir="ltr">{c.email}</div></td>
                    <td className="px-4 py-3" dir="ltr">{c.phone}</td>
                    <td className="px-4 py-3 text-fg-muted">{formatDate(c.registeredAt, lang)}</td>
                    <td className="px-4 py-3 text-end tabular-nums">{c.totalOrders}</td>
                    <td className="px-4 py-3 text-end font-extrabold">{formatJod(c.totalSpending, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <nav className="flex items-center justify-center gap-3 text-sm" aria-label={t('common.page')}>
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-full border border-line px-4 py-2 font-bold disabled:opacity-40">{t('common.previous')}</button>
            <span className="text-fg-muted">{t('common.page')} {page} {t('common.of')} {totalPages}</span>
            <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-full border border-line px-4 py-2 font-bold disabled:opacity-40">{t('common.next')}</button>
          </nav>
        </>
      )}

      <Modal open={!!openId} onClose={() => setOpenId(null)} title={detail.data?.fullName ?? t('admin.customers')} wide>
        {detail.isLoading && <Skeleton className="h-64" />}
        {detail.data && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 text-sm">
              <div><p className="text-fg-muted">{t('checkout.phone')}</p><p dir="ltr" className="font-bold">{detail.data.phone}</p></div>
              <div><p className="text-fg-muted">{t('account.email')}</p><p dir="ltr" className="font-bold">{detail.data.email}</p></div>
              <div><p className="text-fg-muted">{t('admin.customers.registered')}</p><p className="font-bold">{formatDate(detail.data.registeredAt, lang)}</p></div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-4">
              {!detail.data.isActive ? <Badge tone="muted">{t('admin.customers.suspended')}</Badge> : <span />}
              <Button variant={detail.data.isActive ? 'danger' : 'secondary'} onClick={toggleStatus} loading={setStatus.isPending}>
                {detail.data.isActive ? t('admin.customers.suspend') : t('admin.customers.reactivate')}
              </Button>
            </div>
            <section className="space-y-2">
              <h3 className="font-extrabold">{t('account.addresses')}</h3>
              {detail.data.addresses.length === 0 ? <p className="text-sm text-fg-muted">{t('common.empty')}</p> : (
                <ul className="space-y-1 text-sm">{detail.data.addresses.map((a) => <li key={a.id}>{a.area} · {a.street}{a.building ? ` · ${a.building}` : ''}</li>)}</ul>
              )}
            </section>
            <section className="space-y-2">
              <h3 className="font-extrabold">{t('account.orders')}</h3>
              <ul className="divide-y divide-line rounded-xl border border-line text-sm">
                {detail.data.orders.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="font-mono" dir="ltr">{o.orderNumber}</span>
                    <Badge tone="muted">{t(`status.${o.status}` as MessageKey)}</Badge>
                    <span className="font-bold">{formatJod(o.total, lang)}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </Modal>
    </div>
  );
}
