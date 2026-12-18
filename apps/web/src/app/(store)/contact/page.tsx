'use client';
import { MapPin, Phone, MessageCircle, Clock } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { useSettings } from '@/lib/queries';
import { Card, Button, Skeleton } from '@/components/ui';

export default function ContactPage() {
  const { t, lang } = useLang();
  const { data: s, isLoading } = useSettings();
  if (isLoading) return <div className="mx-auto max-w-3xl px-4 py-10"><Skeleton className="h-80" /></div>;
  const hours = s?.workingHours ?? {};
  const days = Object.entries(hours);
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6">
      <h1 className="text-4xl font-black tracking-tight">{t('contact.title')}</h1>
      <Card className="space-y-6 p-7">
        <Row icon={<MapPin className="h-5 w-5" />} label={t('contact.address')} value={(lang === 'ar' ? s?.addressAr : s?.addressEn) || t('contact.notSet')} />
        <Row icon={<Phone className="h-5 w-5" />} label={t('contact.phone')} value={s?.phone || t('contact.notSet')} ltr />
        {s?.whatsappNumber && (
          <Row icon={<MessageCircle className="h-5 w-5" />} label={t('contact.whatsapp')} value={<a className="underline" href={`https://wa.me/${s.whatsappNumber.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer">{s.whatsappNumber}</a>} ltr />
        )}
        <div className="flex gap-4">
          <span className="mt-1 text-brand-600 dark:text-brand"><Clock className="h-5 w-5" /></span>
          <div>
            <p className="text-sm font-bold">{t('contact.hours')}</p>
            {days.length === 0 ? <p className="text-sm text-fg-muted">{t('contact.notSet')}</p> : (
              <ul className="mt-1 space-y-1 text-sm text-fg-muted">
                {days.map(([day, h]) => <li key={day}>{day}: {h.closed ? '—' : `${h.open} – ${h.close}`}</li>)}
              </ul>
            )}
          </div>
        </div>
        {s?.googleMapsUrl && <a href={s.googleMapsUrl} target="_blank" rel="noopener noreferrer"><Button variant="outline">{t('contact.map')}</Button></a>}
      </Card>
    </div>
  );
}

function Row({ icon, label, value, ltr }: { icon: React.ReactNode; label: string; value: React.ReactNode; ltr?: boolean }) {
  return (
    <div className="flex gap-4">
      <span className="mt-1 text-brand-600 dark:text-brand">{icon}</span>
      <div>
        <p className="text-sm font-bold">{label}</p>
        <p className="text-fg-muted" dir={ltr ? 'ltr' : undefined}>{value}</p>
      </div>
    </div>
  );
}
