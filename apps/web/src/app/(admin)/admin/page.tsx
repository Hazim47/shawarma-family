'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { ShoppingBag, CalendarDays, Clock, CheckCircle2, Wallet, TrendingUp, Package, PackageCheck, Trophy } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { api, ApiError } from '@/lib/api';
import { formatDate, formatJod } from '@/lib/format';
import { Card, Badge, Skeleton, EmptyState } from '@/components/ui';
import { MessageKey } from '@/i18n/messages';

interface Analytics {
  totals: { orders: number; ordersToday: number; pendingOrders: number; completedOrders: number; revenue: string; revenueToday: string; products: number; activeProducts: number };
  statusStats: Array<{ status: string; count: number }>;
  bestSellers: Array<{ name: string; quantity: number; orders: number }>;
  salesChart: Array<{ date: string; total: string }>;
  recentOrders: Array<{ id: string; orderNumber: string; status: string; total: string; customerName: string; orderType: string; createdAt: string }>;
}

export default function AdminDashboard() {
  const { t, lang } = useLang();
  const { data, isLoading, error, refetch } = useQuery<Analytics, ApiError>({ queryKey: ['admin-analytics'], queryFn: () => api('/admin/analytics/overview'), refetchInterval: 60_000 });

  if (isLoading) return <div className="grid gap-4 md:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>;
  if (error || !data) return <EmptyState title={t('common.error')} action={<button className="font-bold underline" onClick={() => refetch()}>{t('common.retry')}</button>} />;

  const stats: Array<[MessageKey, string, typeof ShoppingBag]> = [
    ['admin.stats.orders', String(data.totals.orders), ShoppingBag],
    ['admin.stats.ordersToday', String(data.totals.ordersToday), CalendarDays],
    ['admin.stats.pending', String(data.totals.pendingOrders), Clock],
    ['admin.stats.completed', String(data.totals.completedOrders), CheckCircle2],
    ['admin.stats.revenue', formatJod(data.totals.revenue, lang), Wallet],
    ['admin.stats.revenueToday', formatJod(data.totals.revenueToday, lang), TrendingUp],
    ['admin.stats.products', String(data.totals.products), Package],
    ['admin.stats.activeProducts', String(data.totals.activeProducts), PackageCheck],
  ];

  const max = Math.max(1, ...data.salesChart.map((d) => Number(d.total)));

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-black">{t('admin.dashboard')}</h1>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(([k, v, Icon], i) => (
          <motion.div key={k} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
            <Card className="flex items-center justify-between gap-3 p-5">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wide text-fg-muted">{t(k)}</p>
                <p className="mt-1 break-words text-xl font-black leading-tight tabular-nums xl:text-2xl">{v}</p>
              </div>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand text-ink"><Icon className="h-5 w-5" aria-hidden /></span>
            </Card>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="space-y-6 p-6 xl:col-span-2">
          <h2 className="text-lg font-extrabold">{t('admin.stats.chart')}</h2>
          <div className="flex h-56 gap-1.5" role="img" aria-label={t('admin.stats.chart')}>
            {data.salesChart.map((d, i) => (
              <div key={d.date} className="group flex h-full flex-1 flex-col">
                {/* The bar's percentage height resolves against this flexible, definite-height area. */}
                <div className="relative flex min-h-0 flex-1 items-end">
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${(Number(d.total) / max) * 100}%` }}
                    transition={{ duration: 0.6, delay: i * 0.03, ease: 'easeOut' }}
                    className="w-full min-h-[2px] rounded-t-md bg-gradient-to-t from-brand-600 to-brand transition-opacity group-hover:opacity-80"
                  />
                  <span className="pointer-events-none absolute -top-8 start-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] font-bold text-white group-hover:block">{formatJod(d.total, lang)}</span>
                </div>
                <span className="mt-2 text-center text-[10px] text-fg-muted">{d.date.slice(8)}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-4 p-6">
          <h2 className="text-lg font-extrabold">{t('admin.stats.statusStats')}</h2>
          <ul className="space-y-3">
            {data.statusStats.length === 0 && <li className="text-sm text-fg-muted">{t('common.empty')}</li>}
            {data.statusStats.map((s) => (
              <li key={s.status} className="flex items-center justify-between text-sm">
                <span className="font-semibold">{t(`status.${s.status}` as MessageKey)}</span>
                <Badge tone="muted">{s.count}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="p-6 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-extrabold">{t('admin.stats.recent')}</h2>
            <Link href="/admin/orders" className="text-sm font-bold text-brand-600 hover:underline dark:text-brand">{t('admin.orders')}</Link>
          </div>
          {data.recentOrders.length === 0 ? <p className="text-sm text-fg-muted">{t('admin.orders.empty')}</p> : (
            <ul className="divide-y divide-line">
              {data.recentOrders.map((o) => (
                <li key={o.id}>
                  <Link href={`/admin/orders?open=${o.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3 hover:text-brand-600 dark:hover:text-brand">
                    <span className="font-mono text-sm font-bold" dir="ltr">{o.orderNumber}</span>
                    <span className="text-sm">{o.customerName}</span>
                    <Badge tone="muted">{t(`status.${o.status}` as MessageKey)}</Badge>
                    <span className="font-extrabold">{formatJod(o.total, lang)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="space-y-4 p-6">
          <div className="flex items-center gap-2"><Trophy className="h-5 w-5 text-brand-600 dark:text-brand" aria-hidden /><h2 className="text-lg font-extrabold">{t('admin.stats.bestSellers')}</h2></div>
          {data.bestSellers.length === 0 && <p className="text-sm text-fg-muted">{t('common.empty')}</p>}
          <ol className="space-y-3">
            {data.bestSellers.map((b, i) => (
              <li key={b.name} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-full bg-brand text-xs font-black text-ink">{i + 1}</span> {b.name}</span>
                <span className="font-bold tabular-nums">× {b.quantity}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
      <p className="text-xs text-fg-muted">{formatDate(new Date(), lang)}</p>
    </div>
  );
}
