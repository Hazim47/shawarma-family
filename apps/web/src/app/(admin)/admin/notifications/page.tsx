'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLang } from '@/providers/lang';
import { useToast } from '@/providers/toast';
import { api, ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { Button, Card, EmptyState, Skeleton, Badge } from '@/components/ui';

interface Notification { id: string; type: string; titleAr: string; titleEn: string; body: string | null; orderId: string | null; isRead: boolean; createdAt: string }

export default function AdminNotificationsPage() {
  const { t, lang, tErr } = useLang();
  const { notify } = useToast();
  const qc = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const list = useQuery<Notification[], ApiError>({ queryKey: ['admin-notifications', unreadOnly], queryFn: () => api(`/admin/notifications?unreadOnly=${unreadOnly}`) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['admin-notifications'] }); qc.invalidateQueries({ queryKey: ['admin-notifications-count'] }); };
  const markRead = useMutation({ mutationFn: (id: string) => api(`/admin/notifications/${id}/read`, { method: 'PATCH' }), onSuccess: refresh });
  const markAll = useMutation({
    mutationFn: () => api('/admin/notifications/read-all', { method: 'POST' }),
    onSuccess: () => { refresh(); notify(t('common.saved'), 'success'); },
    onError: (e) => notify(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC'), 'error'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-black">{t('admin.notifications')}</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setUnreadOnly((v) => !v)} aria-pressed={unreadOnly}>{unreadOnly ? t('common.all') : t('admin.notif.markRead')}</Button>
          <Button onClick={() => markAll.mutate()} loading={markAll.isPending}>{t('admin.notif.markAll')}</Button>
        </div>
      </div>
      {list.isLoading && <Skeleton className="h-64" />}
      {list.data && list.data.length === 0 && <EmptyState title={t('admin.notif.empty')} />}
      <ul className="space-y-3">
        {list.data?.map((n) => (
          <li key={n.id}>
            <Card className={`flex flex-wrap items-center justify-between gap-4 p-5 ${n.isRead ? 'opacity-70' : 'border-brand'}`}>
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  {!n.isRead && <span className="h-2 w-2 rounded-full bg-brand-600" aria-label="unread" />}
                  <p className="font-extrabold">{lang === 'ar' ? n.titleAr : n.titleEn}</p>
                  <Badge tone={n.type === 'ORDER_CANCELLED' ? 'danger' : 'muted'}>{n.type}</Badge>
                </div>
                {n.body && <p className="text-sm text-fg-muted">{n.body}</p>}
                <p className="text-xs text-fg-muted">{formatDate(n.createdAt, lang)}</p>
              </div>
              {!n.isRead && <Button variant="outline" onClick={() => markRead.mutate(n.id)}>{t('admin.notif.markRead')}</Button>}
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
