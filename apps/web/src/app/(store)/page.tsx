'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, Clock, Flame, Truck, MapPin, Phone, MessageCircle, Sparkles } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { useCategories, useOffers, useProducts, useSettings } from '@/lib/queries';
import { formatJod, pick } from '@/lib/format';
import { ProductCard } from '@/components/store/ProductCard';
import { ProductImage } from '@/components/ProductImage';
import { Button, Card, EmptyState, Skeleton, LinkButton } from '@/components/ui';
import { Logo } from '@/components/Logo';

export default function HomePage() {
  const { t, lang } = useLang();
  const featured = useProducts({ flag: 'featured', pageSize: 6 });
  const best = useProducts({ flag: 'bestseller', pageSize: 4 });
  const categories = useCategories();
  const offers = useOffers();
  const settings = useSettings();
  const s = settings.data;

  return (
    <div>
      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-brand-50 via-page to-page dark:from-brand/10 dark:via-page dark:to-page" aria-hidden />
        <div className="absolute -top-24 end-[-10%] -z-10 h-[420px] w-[420px] rounded-full bg-brand/30 blur-3xl" aria-hidden />
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-2">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: 'easeOut' }} className="space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-bold">
              <Sparkles className="h-3.5 w-3.5 text-brand-600" aria-hidden /> {lang === 'ar' ? 'مطبخ طازج كل يوم' : 'Fresh kitchen, every day'}
            </span>
            <h1 className="text-4xl font-black leading-[1.15] tracking-tight sm:text-5xl lg:text-6xl">
              {lang === 'ar' ? (
                <>الشاورما إلها أهل... <span className="text-brand-600 dark:text-brand">وأهلها Shawarma Family</span></>
              ) : (
                <>Shawarma Has a Family. <span className="text-brand-600 dark:text-brand">Welcome to Ours.</span></>
              )}
            </h1>
            <p className="max-w-xl text-lg text-fg-muted">{t('home.heroSub')}</p>
            <div className="flex flex-wrap gap-3">
              <LinkButton href="/menu" className="px-7 py-3.5 text-base">{t('common.orderNow')} <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden /></LinkButton>
              <LinkButton href="/menu" variant="outline" className="px-7 py-3.5 text-base">{t('common.exploreMenu')}</LinkButton>
            </div>
            {s && (
              <div className="flex flex-wrap gap-4 text-sm text-fg-muted">
                <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" aria-hidden /> ~{s.estimatedPrepMinutes} {t('common.minutes')}</span>
                <span className="flex items-center gap-1.5"><Truck className="h-4 w-4" aria-hidden /> {t('checkout.delivery')}: {formatJod(s.deliveryFee, lang)}</span>
                {!s.isOpen && <span className="font-bold text-red-600">{t('checkout.closed')}</span>}
              </div>
            )}
          </motion.div>

          <motion.div initial={{ opacity: 0, scale: 0.92, rotate: -4 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ duration: 0.9, ease: 'easeOut' }} className="relative mx-auto aspect-square w-full max-w-md">
            <div className="absolute inset-0 rounded-full bg-gradient-to-br from-brand via-brand-400 to-brand-600 shadow-glow" aria-hidden />
            <motion.div animate={{ rotate: 360 }} transition={{ duration: 60, repeat: Infinity, ease: 'linear' }} className="absolute inset-6 rounded-full border-2 border-dashed border-ink/20" aria-hidden />
            <div className="absolute inset-12 grid place-items-center rounded-full bg-ink shadow-card">
              <Logo size={220} intro hover />
            </div>
          </motion.div>
        </div>
      </section>

      {/* Featured */}
      <section className="mx-auto max-w-7xl space-y-8 px-4 py-14 sm:px-6">
        <SectionHead title={t('home.featured')} href="/menu" lang={lang} viewAll={t('menu.title')} />
        {featured.isLoading && <GridSkeleton />}
        {featured.data && featured.data.items.length === 0 && <EmptyState title={t('home.noFeatured')} />}
        {featured.data && featured.data.items.length > 0 && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.data.items.map((p, i) => <ProductCard key={p.id} p={p} index={i} priority={i < 3} />)}
          </div>
        )}
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6">
        <SectionHead title={t('home.categories')} lang={lang} />
        {categories.data && (
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0">
            {categories.data.map((c, i) => (
              <motion.div key={c.id} initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.04 }}>
                <Link href={`/menu?category=${c.slug}`} className="flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-5 py-3 font-bold transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-glow">
                  {pick(c, 'name', lang)}
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </section>

      {/* Best sellers */}
      <section className="mx-auto max-w-7xl space-y-8 px-4 py-14 sm:px-6">
        <SectionHead title={t('home.bestsellers')} href="/menu?flag=bestseller" lang={lang} viewAll={t('menu.title')} />
        {best.isLoading && <GridSkeleton count={4} />}
        {best.data && best.data.items.length > 0 && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {best.data.items.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}
          </div>
        )}
      </section>

      {/* Offers (from the database; hidden entirely when none are active) */}
      {offers.data && offers.data.length > 0 && (
        <section className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6">
          <SectionHead title={t('home.offers')} href="/offers" lang={lang} viewAll={t('offers.title')} />
          <div className="grid gap-5 md:grid-cols-2">
            {offers.data.slice(0, 2).map((o) => (
              <Card key={o.id} className="flex items-center justify-between gap-4 bg-ink p-6 text-white dark:bg-surface-2">
                <div className="space-y-1">
                  <h3 className="text-xl font-extrabold text-brand">{pick(o, 'name', lang)}</h3>
                  <p className="text-sm text-white/70">{pick(o, 'description', lang)}</p>
                </div>
                <span className="shrink-0 rounded-2xl bg-brand px-4 py-3 text-center font-black text-ink">
                  {o.discountType === 'PERCENT' ? `${Number(o.value)}%` : formatJod(o.value, lang)}
                  <span className="block text-[11px] font-bold">{t('offers.off')}</span>
                </span>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Why us */}
      <section className="mx-auto max-w-7xl space-y-10 px-4 py-14 sm:px-6">
        <h2 className="text-center text-3xl font-black">{t('home.whyTitle')}</h2>
        <div className="grid gap-6 md:grid-cols-3">
          {[
            { icon: Flame, h: t('home.why1'), b: t('home.why1s') },
            { icon: Sparkles, h: t('home.why2'), b: t('home.why2s') },
            { icon: Truck, h: t('home.why3'), b: t('home.why3s') },
          ].map(({ icon: Icon, h, b }, i) => (
            <motion.div key={h} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }}>
              <Card className="h-full space-y-3 p-7 transition-shadow hover:shadow-glow">
                <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand text-ink"><Icon className="h-6 w-6" aria-hidden /></div>
                <h3 className="text-lg font-extrabold">{h}</h3>
                <p className="text-sm text-fg-muted">{b}</p>
              </Card>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Contact & location (only values the admin has actually entered) */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <Card className="grid gap-6 p-7 md:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-2xl font-black">{t('home.contact')}</h2>
            <ul className="space-y-3 text-sm">
              <li className="flex items-center gap-2"><MapPin className="h-4 w-4 text-brand-600" aria-hidden /> {(lang === 'ar' ? s?.addressAr : s?.addressEn) || t('contact.notSet')}</li>
              <li className="flex items-center gap-2"><Phone className="h-4 w-4 text-brand-600" aria-hidden /> <span dir="ltr">{s?.phone || t('contact.notSet')}</span></li>
              {s?.whatsappNumber && (
                <li className="flex items-center gap-2"><MessageCircle className="h-4 w-4 text-brand-600" aria-hidden /> <a className="font-semibold underline" href={`https://wa.me/${s.whatsappNumber.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer">{t('contact.whatsapp')}</a></li>
              )}
            </ul>
          </div>
          {s?.googleMapsUrl ? (
            <a href={s.googleMapsUrl} target="_blank" rel="noopener noreferrer" className="group relative grid min-h-48 place-items-center overflow-hidden rounded-xl2 bg-surface-2 font-bold">
              <MapPin className="h-10 w-10 text-brand-600 transition-transform group-hover:-translate-y-1" aria-hidden />
              <span className="absolute bottom-4 text-sm">{t('contact.map')}</span>
            </a>
          ) : (
            <div className="grid min-h-48 place-items-center rounded-xl2 bg-surface-2 text-sm text-fg-muted">{t('contact.notSet')}</div>
          )}
        </Card>
      </section>
    </div>
  );
}

function SectionHead({ title, href, viewAll, lang }: { title: string; href?: string; viewAll?: string; lang: 'ar' | 'en' }) {
  return (
    <div className="flex items-end justify-between gap-4">
      <h2 className="text-3xl font-black tracking-tight">{title}</h2>
      {href && viewAll && (
        <Link href={href} className="inline-flex items-center gap-1 text-sm font-bold text-brand-600 hover:underline dark:text-brand">
          {viewAll} <ArrowRight className={`h-4 w-4 ${lang === 'ar' ? 'rotate-180' : ''}`} aria-hidden />
        </Link>
      )}
    </div>
  );
}

function GridSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => <Skeleton key={i} className="h-80" />)}
    </div>
  );
}
