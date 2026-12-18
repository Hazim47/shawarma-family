'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Check, Clock, Minus, Plus } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { useCart } from '@/providers/cart';
import { useToast } from '@/providers/toast';
import { useProduct, Product, ProductGroup } from '@/lib/queries';
import { filsToJodString, formatJod, pick, toFilsStr } from '@/lib/format';
import { ApiError } from '@/lib/api';
import { ProductImage } from '@/components/ProductImage';
import { Badge, Button, Card, Skeleton, Field, inputClass, EmptyState, LinkButton } from '@/components/ui';

export default function ProductPage({ params }: { params: { slug: string } }) {
  const { slug } = params;
  const { t, lang, tErr } = useLang();
  const { data: p, isLoading, error } = useProduct(slug);
  const { addItem, setDrawerOpen } = useCart();
  const { notify } = useToast();
  const router = useRouter();

  const [sizeId, setSizeId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);

  // Default to the first available size once the product loads.
  useEffect(() => {
    if (!p) return;
    const first = p.sizes.find((s) => s.isAvailable);
    setSizeId(first?.id ?? null);
  }, [p]);

  const selectedSize = p?.sizes.find((s) => s.id === sizeId);

  // Display-only estimate. The server recomputes the price from database values when the item is added.
  const unitEstimate = useMemo(() => {
    if (!p) return 0;
    const base = toFilsStr(p.discountPrice ?? p.basePrice);
    const size = selectedSize ? toFilsStr(selectedSize.priceDelta) : 0;
    const opts = p.customizationGroups.flatMap((g) => g.options.filter((o) => selected[g.id]?.includes(o.id)));
    return base + size + opts.reduce((s, o) => s + toFilsStr(o.additionalPrice), 0);
  }, [p, selectedSize, selected]);

  if (isLoading) return <div className="mx-auto max-w-5xl px-4 py-10"><Skeleton className="h-[480px]" /></div>;
  if (error) {
    return <div className="mx-auto max-w-5xl px-4 py-10"><EmptyState title={t('product.notFound')} action={<LinkButton href="/menu" variant="outline">{t('product.backToMenu')}</LinkButton>} /></div>;
  }
  if (!p) return null;

  const name = pick(p, 'name', lang);
  const desc = pick(p, 'description', lang);

  const toggleOption = (group: ProductGroup, optionId: string) => {
    setSelected((prev) => {
      const current = prev[group.id] ?? [];
      if (group.type === 'SINGLE') return { ...prev, [group.id]: current[0] === optionId ? [] : [optionId] };
      if (current.includes(optionId)) return { ...prev, [group.id]: current.filter((x) => x !== optionId) };
      if (current.length >= group.maxSelect) return prev;
      return { ...prev, [group.id]: [...current, optionId] };
    });
  };

  const validate = (): string | null => {
    if (p.sizes.some((s) => s.isAvailable) && !sizeId) return t('errors.SIZE_REQUIRED');
    for (const g of p.customizationGroups) {
      const n = selected[g.id]?.length ?? 0;
      if (n < g.minSelect || (g.isRequired && n === 0)) return t('product.chooseRequired');
    }
    return null;
  };

  const submit = async () => {
    setFormError(null);
    const v = validate();
    if (v) return setFormError(v);
    setBusy(true);
    try {
      await addItem({
        productId: p.id,
        sizeId,
        optionIds: Object.values(selected).flat(),
        quantity,
        specialInstructions: notes.trim() || undefined,
      });
      setAdded(true);
      notify(t('product.added'), 'success');
      setTimeout(() => setAdded(false), 1600);
      setDrawerOpen(true);
    } catch (e) {
      const msg = e instanceof ApiError ? tErr(e.code, e.message) : t('product.addFailed');
      setFormError(msg);
    } finally {
      setBusy(false);
    }
  };

  const soldOut = !p.isAvailable;

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <button onClick={() => router.back()} className="inline-flex items-center gap-2 text-sm font-bold text-fg-muted hover:text-fg">
        <ArrowLeft className={`h-4 w-4 ${lang === 'ar' ? 'rotate-180' : ''}`} aria-hidden /> {t('common.back')}
      </button>

      <div className="grid gap-8 lg:grid-cols-2">
        <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="group relative aspect-square overflow-hidden rounded-xl2 border border-line shadow-card sm:aspect-[4/3] lg:aspect-square">
          <ProductImage src={p.imageUrl} alt={name} sizes="(max-width: 1024px) 100vw, 50vw" priority />
        </motion.div>

        <div className="space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {p.isBestseller && <Badge tone="ink">{t('menu.flag.bestseller')}</Badge>}
              {p.isNew && <Badge tone="brand">{t('menu.flag.new')}</Badge>}
              {p.isFeatured && <Badge tone="muted">{t('menu.flag.featured')}</Badge>}
            </div>
            <h1 className="text-4xl font-black tracking-tight">{name}</h1>
            <p className="text-fg-muted">{desc}</p>
            <div className="flex flex-wrap items-center gap-4">
              <span className="text-2xl font-black">{formatJod(p.discountPrice ?? p.basePrice, lang)}</span>
              {p.discountPrice && <span className="text-fg-muted line-through">{formatJod(p.basePrice, lang)}</span>}
              {p.prepTimeMinutes && <span className="flex items-center gap-1.5 text-sm text-fg-muted"><Clock className="h-4 w-4" aria-hidden /> {t('product.prepTime')}: {p.prepTimeMinutes} {t('common.minutes')}</span>}
            </div>
          </div>

          {soldOut && <div role="status" className="rounded-xl border border-line bg-surface-2 p-4 font-semibold">{t('product.unavailableNow')}</div>}

          {p.sizes.length > 0 && (
            <fieldset className="space-y-3">
              <legend className="mb-2 text-sm font-bold">{t('product.sizes')} <span className="text-red-600">*</span></legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {p.sizes.map((s) => {
                  const on = sizeId === s.id;
                  return (
                    <label key={s.id} className={`relative flex cursor-pointer flex-col rounded-xl2 border p-3.5 transition-all ${on ? 'border-brand bg-brand-50 shadow-glow dark:bg-brand/10' : 'border-line bg-surface hover:border-brand'} ${!s.isAvailable ? 'pointer-events-none opacity-40' : ''}`}>
                      <input type="radio" name="size" className="sr-only" checked={on} disabled={!s.isAvailable} onChange={() => setSizeId(s.id)} />
                      <span className="font-bold">{pick(s, 'name', lang)}</span>
                      <span className="text-xs text-fg-muted">{Number(s.priceDelta) > 0 ? `+${formatJod(s.priceDelta, lang)}` : '—'}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          {p.customizationGroups.map((g) => {
            const chosen = selected[g.id] ?? [];
            return (
              <fieldset key={g.id} className="space-y-3">
                <legend className="mb-1 flex items-center gap-2 text-sm font-bold">
                  {pick(g, 'name', lang)}
                  {g.isRequired && <span className="text-xs text-red-600">{t('common.required')}</span>}
                </legend>
                <p className="text-xs text-fg-muted">{g.type === 'SINGLE' ? t('common.optional') : t('product.selectionHint', { min: g.minSelect, max: g.maxSelect })}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {g.options.map((o) => {
                    const on = chosen.includes(o.id);
                    return (
                      <label key={o.id} className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-colors ${on ? 'border-brand bg-brand-50 dark:bg-brand/10' : 'border-line bg-surface hover:border-brand'} ${!o.isAvailable ? 'pointer-events-none opacity-40' : ''}`}>
                        <span className="flex items-center gap-3">
                          <input
                            type={g.type === 'SINGLE' ? 'radio' : 'checkbox'}
                            name={g.id}
                            className="h-4 w-4 accent-[#FFC928]"
                            checked={on}
                            disabled={!o.isAvailable}
                            onChange={() => toggleOption(g, o.id)}
                          />
                          <span className="font-semibold">{pick(o, 'name', lang)}</span>
                        </span>
                        <span className="text-sm text-fg-muted">{Number(o.additionalPrice) > 0 ? `+${formatJod(o.additionalPrice, lang)}` : ''}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}

          <Field label={t('product.specialInstructions')} hint={t('common.optional')}>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value.slice(0, 300))} rows={2} placeholder={t('product.specialPlaceholder')} className={inputClass} />
          </Field>

          <Card className="sticky bottom-3 flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3" role="group" aria-label={t('common.quantity')}>
              <button aria-label="−" onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="grid h-11 w-11 place-items-center rounded-full border border-line hover:border-brand"><Minus className="h-4 w-4" /></button>
              <span className="w-8 text-center text-lg font-extrabold tabular-nums" aria-live="polite">{quantity}</span>
              <button aria-label="+" onClick={() => setQuantity((q) => Math.min(50, q + 1))} className="grid h-11 w-11 place-items-center rounded-full border border-line hover:border-brand"><Plus className="h-4 w-4" /></button>
            </div>
            <div className="flex-1">
              <AnimatePresence mode="wait">
                <Button key={added ? 'ok' : 'add'} block onClick={submit} loading={busy} disabled={soldOut}>
                  {added ? <Check className="h-5 w-5" aria-hidden /> : null}
                  {added ? t('product.added') : `${t('common.addToCart')} · ${formatJod(filsToJodString(unitEstimate * quantity), lang)}`}
                </Button>
              </AnimatePresence>
            </div>
          </Card>
          {formError && <p role="alert" className="text-sm font-semibold text-red-600">{formError}</p>}
        </div>
      </div>
    </div>
  );
}
