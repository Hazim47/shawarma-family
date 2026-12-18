'use client';
import { useMemo, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, Search, Upload, ImageOff } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { useToast } from '@/providers/toast';
import { api, ApiError } from '@/lib/api';
import { formatJod, pick, toFilsStr } from '@/lib/format';
import { Product, Paged, Category, ProductGroup, useCategories } from '@/lib/queries';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, inputClass, Modal, Skeleton, Spinner } from '@/components/ui';
import { ProductImage } from '@/components/ProductImage';
import { MessageKey } from '@/i18n/messages';

interface FormValues {
  nameAr: string; nameEn: string; descriptionAr: string; descriptionEn: string;
  basePrice: string; discountPrice: string; categoryId: string; prepTimeMinutes: string; imageUrl: string;
  isActive: boolean; isAvailable: boolean; isFeatured: boolean; isBestseller: boolean; isNew: boolean; isPromotional: boolean;
  sizes: Array<{ id?: string; nameAr: string; nameEn: string; priceDelta: string; isAvailable: boolean }>;
  groupIds: string[];
}

const EMPTY: FormValues = {
  nameAr: '', nameEn: '', descriptionAr: '', descriptionEn: '', basePrice: '', discountPrice: '', categoryId: '', prepTimeMinutes: '', imageUrl: '',
  isActive: true, isAvailable: true, isFeatured: false, isBestseller: false, isNew: false, isPromotional: false, sizes: [], groupIds: [],
};

const MONEY = /^\d+(\.\d{1,3})?$/;

export default function AdminProductsPage() {
  const { t, lang, tErr } = useLang();
  const { notify } = useToast();
  const qc = useQueryClient();
  const categories = useCategories();
  const groups = useQuery<ProductGroup[], ApiError>({ queryKey: ['admin-groups'], queryFn: () => api('/admin/customization-groups') });
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [toDelete, setToDelete] = useState<Product | null>(null);

  const q = useMemo(() => {
    const p = new URLSearchParams({ pageSize: '50' });
    if (search.trim()) p.set('search', search.trim());
    if (categoryId) p.set('categoryId', categoryId);
    if (status !== 'all') p.set('status', status);
    return p.toString();
  }, [search, categoryId, status]);

  const list = useQuery<Paged<Product>, ApiError>({ queryKey: ['admin-products', q], queryFn: () => api(`/admin/products?${q}`) });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-products'] });
    qc.invalidateQueries({ queryKey: ['products'] });
  };

  const toggleAvailability = useMutation({
    mutationFn: ({ id, isAvailable }: { id: string; isAvailable: boolean }) => api(`/admin/products/${id}/availability`, { method: 'PUT', body: { isAvailable } }),
    onSuccess: refresh,
    onError: (e) => notify(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC'), 'error'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api(`/admin/products/${id}`, { method: 'DELETE' }),
    onSuccess: () => { setToDelete(null); refresh(); notify(t('common.deleted'), 'success'); },
    onError: (e) => notify(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC'), 'error'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-black">{t('admin.products')}</h1>
        <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden /> {t('admin.products.new')}</Button>
      </div>

      <Card className="grid gap-4 p-4 md:grid-cols-3">
        <div className="relative self-start">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" aria-hidden />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('admin.products.search')} aria-label={t('common.search')} className={`${inputClass} ps-9`} />
        </div>
        <select aria-label={t('admin.products.category')} className={inputClass} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">{t('common.all')}</option>
          {categories.data?.map((c) => <option key={c.id} value={c.id}>{pick(c, 'name', lang)}</option>)}
        </select>
        <select aria-label={t('admin.products.statusFilter')} className={inputClass} value={status} onChange={(e) => setStatus(e.target.value as any)}>
          <option value="all">{t('common.all')}</option>
          <option value="active">{t('common.active')}</option>
          <option value="inactive">{t('common.inactive')}</option>
        </select>
      </Card>

      {list.isLoading && <Skeleton className="h-96" />}
      {list.data && list.data.items.length === 0 && <EmptyState title={t('common.empty')} />}
      {list.data && list.data.items.length > 0 && (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-2 text-xs uppercase tracking-wide text-fg-muted">
              <tr>
                <th className="px-4 py-3 text-start">{t('admin.products.nameEn')}</th>
                <th className="px-4 py-3 text-start">{t('admin.products.category')}</th>
                <th className="px-4 py-3 text-start">{t('admin.products.basePrice')}</th>
                <th className="px-4 py-3 text-start">{t('admin.products.flags')}</th>
                <th className="px-4 py-3 text-start">{t('admin.products.available')}</th>
                <th className="px-4 py-3 text-end"><span className="sr-only">{t('common.edit')}</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.data.items.map((p) => (
                <tr key={p.id} className={!p.isActive ? 'opacity-60' : ''}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="relative hidden h-10 w-10 shrink-0 overflow-hidden rounded-lg sm:block"><ProductImage src={p.imageUrl} alt={p.nameEn} sizes="40px" /></span>
                      <div><p className="font-bold">{p.nameEn}</p><p className="text-xs text-fg-muted">{p.nameAr}</p></div>
                    </div>
                  </td>
                  <td className="px-4 py-3">{pick(p.category, 'name', lang)}</td>
                  <td className="px-4 py-3 font-semibold">
                    {p.discountPrice ? <><span className="line-through text-fg-muted">{formatJod(p.basePrice, lang)}</span> {formatJod(p.discountPrice, lang)}</> : formatJod(p.basePrice, lang)}
                  </td>
                  <td className="px-4 py-3"><div className="flex flex-wrap gap-1">
                    {p.isFeatured && <Badge tone="muted">{t('admin.products.featured')}</Badge>}
                    {p.isBestseller && <Badge tone="ink">{t('admin.products.bestseller')}</Badge>}
                    {p.isNew && <Badge tone="brand">{t('admin.products.flagNew')}</Badge>}
                    {p.isPromotional && <Badge tone="muted">{t('admin.products.promo')}</Badge>}
                    {!p.isActive && <Badge tone="danger">{t('common.inactive')}</Badge>}
                  </div></td>
                  <td className="px-4 py-3">
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input type="checkbox" className="peer sr-only" checked={p.isAvailable} onChange={(e) => toggleAvailability.mutate({ id: p.id, isAvailable: e.target.checked })} aria-label={`${t('admin.products.available')}: ${p.nameEn}`} />
                      <span className="relative h-6 w-11 rounded-full bg-surface-2 transition-colors after:absolute after:start-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-emerald-500 peer-checked:after:translate-x-5 rtl:peer-checked:after:-translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-brand" />
                    </label>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button aria-label={`${t('common.edit')}: ${p.nameEn}`} onClick={() => setEditing(p)} className="rounded-full p-2 hover:bg-surface-2"><Pencil className="h-4 w-4" /></button>
                      <button aria-label={`${t('common.delete')}: ${p.nameEn}`} onClick={() => setToDelete(p)} className="rounded-full p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {editing && (
        <ProductEditor
          key={editing === 'new' ? 'new' : editing.id}
          product={editing === 'new' ? null : editing}
          categories={categories.data ?? []}
          groups={groups.data ?? []}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); refresh(); notify(t('common.saved'), 'success'); }}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        title={t('common.confirm')}
        body={t('admin.products.deleteConfirm')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        busy={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}

function ProductEditor({ product, categories, groups, onClose, onSaved }: { product: Product | null; categories: Category[]; groups: ProductGroup[]; onClose: () => void; onSaved: () => void }) {
  const { t, tErr } = useLang();
  const { notify } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const form = useForm<FormValues>({
    defaultValues: product
      ? {
          nameAr: product.nameAr, nameEn: product.nameEn, descriptionAr: product.descriptionAr, descriptionEn: product.descriptionEn,
          basePrice: product.basePrice, discountPrice: product.discountPrice ?? '', categoryId: product.category.id,
          prepTimeMinutes: product.prepTimeMinutes?.toString() ?? '', imageUrl: product.imageUrl ?? '',
          isActive: product.isActive, isAvailable: product.isAvailable, isFeatured: product.isFeatured, isBestseller: product.isBestseller,
          isNew: product.isNew, isPromotional: product.isPromotional,
          sizes: product.sizes.map((s) => ({ id: s.id, nameAr: s.nameAr, nameEn: s.nameEn, priceDelta: s.priceDelta, isAvailable: s.isAvailable })),
          groupIds: product.customizationGroups.map((g) => g.id),
        }
      : { ...EMPTY, categoryId: categories[0]?.id ?? '' },
  });
  const sizes = useFieldArray({ control: form.control, name: 'sizes' });
  const selectedGroups = form.watch('groupIds');
  const imageUrl = form.watch('imageUrl');

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const body = new FormData();
      body.append('file', file);
      // Goes through the shared client, so an expired access token is renewed and the upload is retried once.
      const data = await api<{ url: string }>('/admin/uploads/image?folder=products', { method: 'POST', body });
      form.setValue('imageUrl', data.url, { shouldDirty: true });
    } catch (e) {
      notify(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC'), 'error');
    } finally {
      setUploading(false);
    }
  };

  const save = form.handleSubmit(async (v) => {
    setServerError(null);
    const payload = {
      nameAr: v.nameAr.trim(), nameEn: v.nameEn.trim(),
      descriptionAr: v.descriptionAr.trim(), descriptionEn: v.descriptionEn.trim(),
      basePrice: v.basePrice.trim(), discountPrice: v.discountPrice.trim() ? v.discountPrice.trim() : null,
      categoryId: v.categoryId,
      prepTimeMinutes: v.prepTimeMinutes ? Number(v.prepTimeMinutes) : null,
      imageUrl: v.imageUrl || null,
      isActive: v.isActive, isAvailable: v.isAvailable, isFeatured: v.isFeatured, isBestseller: v.isBestseller, isNew: v.isNew, isPromotional: v.isPromotional,
      sizes: v.sizes.map((s, i) => ({ ...(s.id ? { id: s.id } : {}), nameAr: s.nameAr.trim(), nameEn: s.nameEn.trim(), priceDelta: s.priceDelta || '0', isAvailable: s.isAvailable, sortOrder: i })),
    };
    try {
      const saved = product
        ? await api<Product>(`/admin/products/${product.id}`, { method: 'PATCH', body: payload as any })
        : await api<Product>('/admin/products', { method: 'POST', body: payload as any });
      // Keep the group order exactly as selected in the form.
      await api(`/admin/products/${saved.id}/customization-groups`, { method: 'PUT', body: { groupIds: v.groupIds } });
      onSaved();
    } catch (e) {
      setServerError(e instanceof ApiError ? (e.details && Array.isArray(e.details) ? (e.details as string[]).join(' · ') : tErr(e.code, e.message)) : t('errors.GENERIC'));
    }
  });

  const req = { required: t('common.required') as string };
  const priceRule = { pattern: { value: MONEY, message: t('admin.products.priceInvalid') } };
  // Mirrors the server rule (discount < base price). The server still enforces it.
  const discountRule = {
    ...priceRule,
    validate: (v: string) => {
      if (!v.trim()) return true;
      const base = form.getValues('basePrice').trim();
      return !MONEY.test(base) || toFilsStr(v.trim()) < toFilsStr(base) || t('admin.products.discountInvalid');
    },
  };

  return (
    <Modal open onClose={onClose} title={product ? product.nameEn : t('admin.products.new')} wide>
      <form onSubmit={save} noValidate className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('admin.products.nameEn')} error={form.formState.errors.nameEn?.message}><input className={inputClass} {...form.register('nameEn', req)} /></Field>
          <Field label={t('admin.products.nameAr')} error={form.formState.errors.nameAr?.message}><input className={inputClass} {...form.register('nameAr', req)} /></Field>
          <Field label={t('admin.products.descEn')}><textarea rows={2} className={inputClass} {...form.register('descriptionEn')} /></Field>
          <Field label={t('admin.products.descAr')}><textarea rows={2} className={inputClass} {...form.register('descriptionAr')} /></Field>
          <Field label={t('admin.products.basePrice')} error={form.formState.errors.basePrice?.message}><input dir="ltr" inputMode="decimal" className={inputClass} {...form.register('basePrice', { ...req, ...priceRule })} /></Field>
          <Field label={t('admin.products.discountPrice')} error={form.formState.errors.discountPrice?.message}><input dir="ltr" inputMode="decimal" className={inputClass} {...form.register('discountPrice', discountRule)} /></Field>
          <Field label={t('admin.products.category')} error={form.formState.errors.categoryId?.message}>
            <select className={inputClass} {...form.register('categoryId', req)}>
              <option value="">{t('admin.products.noneCategory')}</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.nameEn} · {c.nameAr}</option>)}
            </select>
          </Field>
          <Field label={t('admin.products.prep')}><input dir="ltr" type="number" min={1} max={600} className={inputClass} {...form.register('prepTimeMinutes')} /></Field>
        </div>

        <fieldset className="space-y-3">
          <legend className="mb-2 font-extrabold">{t('admin.products.image')}</legend>
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative h-24 w-24 overflow-hidden rounded-xl2 border border-line">
              {imageUrl ? <ProductImage src={imageUrl} alt="" sizes="96px" /> : <div className="grid h-full place-items-center text-fg-muted"><ImageOff className="h-6 w-6" aria-hidden /></div>}
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-line px-4 py-2 text-sm font-bold hover:border-brand">
              {uploading ? <Spinner label="" /> : <Upload className="h-4 w-4" aria-hidden />}
              {t('admin.products.uploadImage')}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
            </label>
            {imageUrl && <button type="button" className="text-sm font-semibold text-red-600" onClick={() => form.setValue('imageUrl', '', { shouldDirty: true })}>{t('common.delete')}</button>}
            <p className="w-full text-xs text-fg-muted">{t('admin.uploadHint')}</p>
          </div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-2 flex w-full items-center justify-between font-extrabold">
            {t('admin.products.sizes')}
            <Button type="button" variant="outline" className="min-h-9 px-3 py-1" onClick={() => sizes.append({ nameAr: '', nameEn: '', priceDelta: '0', isAvailable: true })}>{t('admin.products.addSize')}</Button>
          </legend>
          {sizes.fields.map((f, i) => (
            <div key={f.id} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-[1fr_1fr_120px_auto_auto] sm:items-end">
              <Field label={t('admin.products.sizeNameEn')}><input className={inputClass} {...form.register(`sizes.${i}.nameEn`, req)} /></Field>
              <Field label={t('admin.products.sizeNameAr')}><input className={inputClass} {...form.register(`sizes.${i}.nameAr`, req)} /></Field>
              <Field label={t('admin.products.priceDelta')}><input dir="ltr" className={inputClass} {...form.register(`sizes.${i}.priceDelta`, priceRule)} /></Field>
              <label className="flex items-center gap-2 pb-3 text-sm font-semibold"><input type="checkbox" className="h-4 w-4 accent-[#FFC928]" {...form.register(`sizes.${i}.isAvailable`)} />{t('admin.products.available')}</label>
              <button type="button" aria-label={t('common.delete')} onClick={() => sizes.remove(i)} className="mb-1 rounded-full p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-2 font-extrabold">{t('admin.products.groups')}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {groups.map((g) => {
              const on = selectedGroups.includes(g.id);
              return (
                <label key={g.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${on ? 'border-brand bg-brand-50 dark:bg-brand/10' : 'border-line'}`}>
                  <input type="checkbox" className="h-4 w-4 accent-[#FFC928]" checked={on} onChange={(e) => form.setValue('groupIds', e.target.checked ? [...selectedGroups, g.id] : selectedGroups.filter((x) => x !== g.id), { shouldDirty: true })} />
                  <span className="font-semibold">{g.nameEn} · {g.nameAr}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="grid gap-2 sm:grid-cols-3">
          <legend className="mb-2 font-extrabold">{t('admin.products.flags')}</legend>
          {([['isActive', 'common.active'], ['isAvailable', 'admin.products.available'], ['isFeatured', 'admin.products.featured'], ['isBestseller', 'admin.products.bestseller'], ['isNew', 'admin.products.flagNew'], ['isPromotional', 'admin.products.promo']] as const).map(([name, key]) => (
            <label key={name} className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4 accent-[#FFC928]" {...form.register(name)} />{t(key as MessageKey)}</label>
          ))}
        </fieldset>

        {serverError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700 dark:bg-red-950 dark:text-red-200">{serverError}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" loading={form.formState.isSubmitting}>{t('common.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}
