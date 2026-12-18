'use client';
import { useLang } from '@/providers/lang';
import { useOffers } from '@/lib/queries';
import { formatDate, formatJod, pick } from '@/lib/format';
import { Button, Card, EmptyState, Skeleton, Badge, LinkButton } from '@/components/ui';

export default function OffersPage() {
  const { t, lang } = useLang();
  const offers = useOffers();
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
      <h1 className="text-4xl font-black tracking-tight">{t('offers.title')}</h1>
      {offers.isLoading && <Skeleton className="h-64" />}
      {offers.data && offers.data.length === 0 && <EmptyState title={t('offers.none')} action={<LinkButton href="/menu">{t('common.exploreMenu')}</LinkButton>} />}
      {offers.data && offers.data.length > 0 && (
        <div className="grid gap-6 md:grid-cols-2">
          {offers.data.map((o) => (
            <Card key={o.id} className="space-y-4 p-6">
              <div className="flex items-start justify-between gap-4">
                <h2 className="text-2xl font-extrabold">{pick(o, 'name', lang)}</h2>
                <Badge tone="ink">{o.discountType === 'PERCENT' ? `${Number(o.value)}%` : formatJod(o.value, lang)} {t('offers.off')}</Badge>
              </div>
              <p className="text-fg-muted">{pick(o, 'description', lang)}</p>
              <ul className="space-y-1 text-sm">
                {Number(o.minOrderValue) > 0 && <li>{t('offers.minOrder')}: {formatJod(o.minOrderValue, lang)}</li>}
                {(o.products.length > 0 || o.categories.length > 0) && (
                  <li>{t('offers.appliesTo')}: {[...o.categories.map((c) => pick(c, 'name', lang)), ...o.products.map((p) => pick(p, 'name', lang))].join('، ')}</li>
                )}
                {o.endsAt && <li>{t('offers.validUntil')}: {formatDate(o.endsAt, lang)}</li>}
              </ul>
              <LinkButton href="/menu" variant="outline">{t('common.orderNow')}</LinkButton>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
