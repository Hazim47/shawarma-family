'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { io, Socket } from 'socket.io-client';
import { motion } from 'framer-motion';
import { Check, Circle, Radio } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { api, ApiError } from '@/lib/api';
import { SOCKET_URL } from '@/lib/config';
import { formatDate, formatJod } from '@/lib/format';
import { Button, Card, Field, inputClass, Badge } from '@/components/ui';
import { useToast } from '@/providers/toast';
import { MessageKey } from '@/i18n/messages';

const STEPS = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const;
type Status = (typeof STEPS)[number] | 'CANCELLED';

interface TrackedOrder {
  id: string;
  orderNumber: string;
  status: Status;
  orderType: 'DELIVERY' | 'PICKUP';
  total: string;
  updatedAt: string;
  history: Array<{ status: Status; at: string }>;
}

export default function TrackPage() {
  return <Suspense fallback={null}><Track /></Suspense>;
}

function Track() {
  const { t, lang, tErr } = useLang();
  const { notify } = useToast();
  const params = useSearchParams();
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [creds, setCreds] = useState<{ orderNumber: string; phone: string } | null>(null);
  const [live, setLive] = useState(false);

  const schema = useMemo(
    () => z.object({ orderNumber: z.string().trim().min(6, t('track.notFound')).max(40), phone: z.string().trim().regex(/^\+?[0-9]{7,15}$/, t('checkout.phoneInvalid')) }),
    [t],
  );
  const form = useForm<{ orderNumber: string; phone: string }>({ resolver: zodResolver(schema), defaultValues: { orderNumber: '', phone: '' } });

  useEffect(() => {
    const n = params.get('n');
    if (n) form.setValue('orderNumber', n);
    try {
      const saved = sessionStorage.getItem('sf_last_order');
      if (saved) {
        const { orderNumber, phone } = JSON.parse(saved);
        if (!n || n === orderNumber) {
          form.setValue('orderNumber', orderNumber);
          form.setValue('phone', phone);
        }
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const lookup = form.handleSubmit(async (v) => {
    setNotFound(false);
    try {
      const data = await api<TrackedOrder>(`/orders/track?orderNumber=${encodeURIComponent(v.orderNumber.trim())}&phone=${encodeURIComponent(v.phone.trim())}`, { auth: false });
      setOrder(data);
      setCreds({ orderNumber: v.orderNumber.trim(), phone: v.phone.trim() });
    } catch (e) {
      setOrder(null);
      if (e instanceof ApiError && e.status !== 404) notify(tErr(e.code, e.message));
      setNotFound(true);
    }
  });

  // Real-time updates: the socket joins the order's room only after the server verifies number + phone.
  useEffect(() => {
    if (!creds) return;
    const socket: Socket = io(SOCKET_URL, { withCredentials: true, transports: ['websocket', 'polling'] });
    socket.on('connect', () => {
      socket.emit('order:subscribe', creds, (ack: { ok: boolean }) => setLive(!!ack?.ok));
    });
    socket.on('order:updated', (payload: { status: Status; at: string }) => {
      setOrder((prev) => (prev ? { ...prev, status: payload.status, updatedAt: payload.at, history: [...prev.history, { status: payload.status, at: payload.at }] } : prev));
    });
    socket.on('disconnect', () => setLive(false));
    return () => {
      socket.disconnect();
      setLive(false);
    };
  }, [creds]);

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6">
      <header className="space-y-2">
        <h1 className="text-4xl font-black tracking-tight">{t('track.title')}</h1>
        <p className="text-fg-muted">{t('track.sub')}</p>
      </header>

      <Card className="p-6">
        <form onSubmit={lookup} noValidate className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label={t('track.orderNumber')} error={form.formState.errors.orderNumber?.message}>
            <input dir="ltr" className={`${inputClass} font-mono uppercase`} {...form.register('orderNumber')} />
          </Field>
          <Field label={t('checkout.phone')} error={form.formState.errors.phone?.message}>
            <input dir="ltr" type="tel" className={inputClass} {...form.register('phone')} />
          </Field>
          <Button type="submit" loading={form.formState.isSubmitting}>{t('track.submit')}</Button>
        </form>
        {notFound && <p role="alert" className="mt-4 text-sm font-semibold text-red-600">{t('track.notFound')}</p>}
      </Card>

      {order && (
        <Card className="space-y-8 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-fg-muted">{t('checkout.orderNumber')}</p>
              <p className="font-mono text-xl font-black" dir="ltr">{order.orderNumber}</p>
            </div>
            <div className="flex items-center gap-2">
              {live && <Badge tone="success"><Radio className="me-1 h-3 w-3 animate-pulse" aria-hidden /> {t('track.live')}</Badge>}
              <Badge tone={order.status === 'CANCELLED' ? 'danger' : 'ink'}>{t(`status.${order.status}` as MessageKey)}</Badge>
            </div>
          </div>

          {order.status === 'CANCELLED' ? (
            <p className="rounded-xl bg-red-50 p-4 font-semibold text-red-700 dark:bg-red-950 dark:text-red-200">{t('status.CANCELLED')}</p>
          ) : (
            <ol className="relative space-y-6 ps-2" aria-label={t('track.title')}>
              {STEPS.filter((s) => order.orderType === 'PICKUP' ? s !== 'OUT_FOR_DELIVERY' : true).map((s, i, arr) => {
                const idx = arr.indexOf(order.status as (typeof STEPS)[number]);
                const done = i < idx || (i === idx && order.status === 'DELIVERED');
                const current = i === idx && order.status !== 'DELIVERED';
                return (
                  <motion.li key={s} initial={{ opacity: 0, x: lang === 'ar' ? 12 : -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }} className="flex items-center gap-4">
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 ${done || current ? 'border-brand bg-brand text-ink' : 'border-line text-fg-muted'} ${current ? 'animate-pulse shadow-glow' : ''}`}>
                      {done ? <Check className="h-4 w-4" aria-hidden /> : <Circle className="h-3 w-3" aria-hidden />}
                    </span>
                    <span className={`font-bold ${done || current ? 'text-fg' : 'text-fg-muted'}`}>
                      {t(`status.${s}` as MessageKey)}
                      {current && <span className="ms-2 text-xs font-semibold text-brand-600 dark:text-brand">●</span>}
                    </span>
                  </motion.li>
                );
              })}
            </ol>
          )}

          <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl2 bg-surface-2 p-4 text-sm">
            <div>
              <dt className="text-xs text-fg-muted">{t('checkout.orderType')}</dt>
              <dd className="font-bold">{order.orderType === 'DELIVERY' ? t('checkout.delivery') : t('checkout.pickup')}</dd>
            </div>
            <div className="text-end">
              <dt className="text-xs text-fg-muted">{t('common.total')}</dt>
              <dd className="font-extrabold">{formatJod(order.total, lang)}</dd>
            </div>
          </dl>

          <p className="mt-4 text-xs text-fg-muted">{t('track.updatedAt')}: {formatDate(order.updatedAt, lang)}</p>
        </Card>
      )}
    </div>
  );
}
