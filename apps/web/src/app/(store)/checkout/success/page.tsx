'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { Button, Card, LinkButton } from '@/components/ui';

export default function SuccessPage() {
  return <Suspense fallback={null}><Success /></Suspense>;
}

function Success() {
  const { t } = useLang();
  const n = useSearchParams().get('n') ?? '';
  return (
    <div className="mx-auto max-w-xl px-4 py-16 sm:px-6">
      <Card className="space-y-6 p-8 text-center">
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-brand text-ink shadow-glow">
          <CheckCircle2 className="h-10 w-10" aria-hidden />
        </div>
        <h1 className="text-3xl font-black">{t('checkout.success')}</h1>
        <p className="text-fg-muted">{t('checkout.successSub')}</p>
        <div className="rounded-xl2 bg-surface-2 p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-fg-muted">{t('checkout.orderNumber')}</p>
          <p className="mt-1 font-mono text-2xl font-black" dir="ltr">{n || '—'}</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <LinkButton href={`/track?n=${encodeURIComponent(n)}`} block className="flex-1">{t('checkout.trackNow')}</LinkButton>
          <LinkButton href="/menu" block variant="outline" className="flex-1">{t('checkout.keepShopping')}</LinkButton>
        </div>
      </Card>
    </div>
  );
}
