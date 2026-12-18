'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { useCategories, useProducts, ProductFilters } from '@/lib/queries';
import { pick } from '@/lib/format';
import { ProductCard } from '@/components/store/ProductCard';
import { Button, EmptyState, Skeleton } from '@/components/ui';

export default function MenuPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10"><Skeleton className="h-96" /></div>}>
      <MenuContent />
    </Suspense>
  );
}

const FLAGS = ['featured', 'bestseller', 'new', 'promotional'] as const;

function MenuContent() {
  const { t, lang } = useLang();
  const router = useRouter();
  const params = useSearchParams();
  const categories = useCategories();

  const [search, setSearch] = useState(params.get('q') ?? '');
  const [debounced, setDebounced] = useState(search);
  const [page, setPage] = useState(1);
  const category = params.get('category') ?? '';
  const flag = (FLAGS as readonly string[]).includes(params.get('flag') ?? '') ? (params.get('flag') as ProductFilters['flag']) : undefined;

  useEffect(() => {
    const id = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(id);
  }, [search]);

  useEffect(() => setPage(1), [category, flag, debounced]);

  const filters: ProductFilters = useMemo(
    () => ({ categorySlug: category || undefined, flag, search: debounced || undefined, page, pageSize: 12 }),
    [category, flag, debounced, page],
  );
  const products = useProducts(filters);

  const setParam = (key: string, value: string) => {
    const q = new URLSearchParams(params.toString());
    if (value) q.set(key, value);
    else q.delete(key);
    router.replace(`/menu${q.toString() ? `?${q}` : ''}`, { scroll: false });
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      <header className="space-y-5">
        <h1 className="text-4xl font-black tracking-tight">{t('menu.title')}</h1>
        <div className="relative">
          <Search className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-fg-muted" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('menu.searchPlaceholder')}
            aria-label={t('common.search')}
            className="w-full rounded-full border border-line bg-surface py-3.5 ps-12 pe-12 text-base focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
          />
          {search && (
            <button onClick={() => setSearch('')} aria-label={t('common.close')} className="absolute end-3 top-1/2 -translate-y-1/2 rounded-full p-2 hover:bg-surface-2">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div role="group" aria-label={t('menu.title')} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          <Chip active={!category && !flag} onClick={() => router.replace('/menu')}>{t('menu.filter.all')}</Chip>
          {categories.data?.map((c) => (
            <Chip key={c.id} active={category === c.slug} onClick={() => setParam('category', c.slug)}>{pick(c, 'name', lang)}</Chip>
          ))}
          {FLAGS.map((f) => (
            <Chip key={f} active={flag === f} onClick={() => setParam('flag', flag === f ? '' : f)}>{t(`menu.flag.${f}` as any)}</Chip>
          ))}
        </div>
      </header>

      {products.isLoading && (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-80" />)}
        </div>
      )}
      {products.isError && (
        <EmptyState title={t('common.error')} body={t('errors.NETWORK')} action={<Button variant="outline" onClick={() => products.refetch()}>{t('common.retry')}</Button>} />
      )}
      {products.data && products.data.items.length === 0 && <EmptyState title={t('menu.noResults')} />}
      {products.data && products.data.items.length > 0 && (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.data.items.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}
          </div>
          {products.data.totalPages > 1 && (
            <nav aria-label={t('common.page')} className="flex items-center justify-center gap-3">
              <Button variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{t('common.previous')}</Button>
              <span className="text-sm text-fg-muted">{t('common.page')} {page} {t('common.of')} {products.data.totalPages}</span>
              <Button variant="outline" disabled={page >= products.data.totalPages} onClick={() => setPage((p) => p + 1)}>{t('common.next')}</Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`shrink-0 rounded-full border px-4 py-2 text-sm font-bold transition-all ${active ? 'border-brand bg-brand text-ink shadow-glow' : 'border-line bg-surface hover:border-brand'}`}
    >
      {children}
    </button>
  );
}
