'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Plus } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { Product } from '@/lib/queries';
import { formatJod, pick } from '@/lib/format';
import { ProductImage } from '../ProductImage';
import { Badge } from '../ui';

export function ProductCard({ p, index = 0, priority = false }: { p: Product; index?: number; priority?: boolean }) {
  const { t, lang } = useLang();
  const name = pick(p, 'name', lang);
  const desc = pick(p, 'description', lang);
  const hasDiscount = !!p.discountPrice;
  const flags: Array<[boolean, string]> = [[p.isBestseller, t('menu.flag.bestseller')], [p.isFeatured, t('menu.flag.featured')], [p.isNew, t('menu.flag.new')], [p.isPromotional, t('menu.flag.promotional')]];

  return (
    <motion.article
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.45, delay: Math.min(index, 6) * 0.05 }}
      whileHover={{ y: -4 }}
      className="group flex flex-col overflow-hidden rounded-xl2 border border-line bg-surface shadow-card transition-shadow hover:shadow-glow"
    >
      <Link href={`/menu/${p.slug}`} className="relative block aspect-[4/3] overflow-hidden">
        <ProductImage src={p.imageUrl} alt={name} priority={priority} />
        <div className="absolute start-3 top-3 flex flex-wrap gap-1.5">
          {flags.filter(([on]) => on).slice(0, 2).map(([, label]) => <Badge key={label} tone="ink">{label}</Badge>)}
        </div>
        {!p.isAvailable && (
          <div className="absolute inset-0 grid place-items-center bg-black/60 text-sm font-bold text-white">{t('common.unavailable')}</div>
        )}
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <Link href={`/menu/${p.slug}`} className="text-lg font-extrabold leading-snug hover:text-brand-600 dark:hover:text-brand">{name}</Link>
        </div>
        <p className="line-clamp-2 text-sm text-fg-muted">{desc}</p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-3">
          <div className="flex flex-col">
            {hasDiscount && <span className="text-xs text-fg-muted line-through">{formatJod(p.basePrice, lang)}</span>}
            <span className="text-base font-extrabold">{formatJod(p.discountPrice ?? p.basePrice, lang)}</span>
          </div>
          <Link href={`/menu/${p.slug}`} aria-label={`${t('common.addToCart')}: ${name}`} className="grid h-11 w-11 place-items-center rounded-full bg-brand text-ink shadow-glow transition-transform hover:scale-105 active:scale-95">
            <Plus className="h-5 w-5" aria-hidden />
          </Link>
        </div>
      </div>
    </motion.article>
  );
}
