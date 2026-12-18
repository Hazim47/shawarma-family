'use client';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { useToast } from '@/providers/toast';
import { api, ApiError } from '@/lib/api';
import { Category, Offer, useCategories } from '@/lib/queries';
import { formatJod, pick } from '@/lib/format';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, inputClass, Modal, Skeleton } from '@/components/ui';

interface AdminOffer { id: string; nameAr: string; nameEn: string; descriptionAr: string; descriptionEn: string; discountType: 'PERCENT' | 'FIXED'; value: string; minOrderValue: string; startsAt: string | null; endsAt: string | null; isActive: boolean; productIds: string[]; categoryIds: string[] }
interface Coupon { id: string; code: string; discountType: 'PERCENT' | 'FIXED'; value: string; minOrderTotal: string; startsAt: string | null; endsAt: string | null; usageLimit: number | null; usedCount: number; isActive: boolean }
type Tab = 'offers' | 'coupons';

export default function AdminOffersPage() {
  const { t, lang, tErr } = useLang();
  const { notify } = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('offers');
  const offers = useQuery<AdminOffer[], ApiError>({ queryKey: ['admin-offers'], queryFn: () => api('/admin/offers') });
  const coupons = useQuery<Coupon[], ApiError>({ queryKey: ['admin-coupons'], queryFn: () => api('/admin/coupons') });
  const categories = useCategories();
  const [editOffer, setEditOffer] = useState<AdminOffer | 'new' | null>(null);
  const [editCoupon, setEditCoupon] = useState<Coupon | 'new' | null>(null);
  const [toDelete, setToDelete] = useState<{ kind: Tab; id: string; label: string } | null>(null);

  const refresh = () => { qc.invalidateQueries({ queryKey: ['admin-offers'] }); qc.invalidateQueries({ queryKey: ['admin-coupons'] }); qc.invalidateQueries({ queryKey: ['offers'] }); };
  const remove = useMutation({
    mutationFn: (d: { kind: Tab; id: string }) => api(`/admin/${d.kind}/${d.id}`, { method: 'DELETE' }),
    onSuccess: () => { setToDelete(null); refresh(); notify(t('common.deleted'), 'success'); },
    onError: (e) => notify(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC'), 'error'),
  });
  const toggle = useMutation({
    mutationFn: (d: { kind: Tab; id: string; isActive: boolean }) => api(`/admin/${d.kind}/${d.id}`, { method: 'PATCH', body: d.kind === 'offers' ? { ...offerPayload(offers.data!.find((o) => o.id === d.id)!), isActive: d.isActive } : { ...couponPayload(coupons.data!.find((c) => c.id === d.id)!), isActive: d.isActive } }),
    onSuccess: refresh,
    onError: (e) => notify(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC'), 'error'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-black">{t('admin.offers')}</h1>
        <Button onClick={() => (tab === 'offers' ? setEditOffer('new') : setEditCoupon('new'))}><Plus className="h-4 w-4" aria-hidden /> {tab === 'offers' ? t('admin.offers.new') : t('admin.coupons.new')}</Button>
      </div>
      <div role="tablist" className="flex gap-2 border-b border-line">
        {(['offers', 'coupons'] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-4 py-3 text-sm font-bold ${tab === k ? 'border-brand' : 'border-transparent text-fg-muted'}`}>
            {k === 'offers' ? t('admin.offers') : t('admin.coupons.code')}
          </button>
        ))}
      </div>

      {tab === 'offers' && (
        offers.isLoading ? <Skeleton className="h-64" /> :
        !offers.data?.length ? <EmptyState title={t('common.empty')} /> :
        <ul className="grid gap-4 md:grid-cols-2">
          {offers.data.map((o) => (
            <li key={o.id}>
              <Card className={`space-y-3 p-5 ${o.isActive ? '' : 'opacity-60'}`}>
                <div className="flex items-start justify-between gap-3">
                  <div><h2 className="font-extrabold">{lang === 'ar' ? o.nameAr : o.nameEn}</h2><p className="text-sm text-fg-muted">{lang === 'ar' ? o.descriptionAr : o.descriptionEn}</p></div>
                  <Badge tone="ink">{o.discountType === 'PERCENT' ? `${Number(o.value)}%` : formatJod(o.value, lang)}</Badge>
                </div>
                <p className="text-sm">{t('admin.offers.minValue')}: {formatJod(o.minOrderValue, lang)} · {o.categoryIds.length} {t('admin.categories')} · {o.productIds.length} {t('admin.products')}</p>
                <Actions active={o.isActive} onToggle={() => toggle.mutate({ kind: 'offers', id: o.id, isActive: !o.isActive })} onEdit={() => setEditOffer(o)} onDelete={() => setToDelete({ kind: 'offers', id: o.id, label: o.nameEn })} t={t} />
              </Card>
            </li>
          ))}
        </ul>
      )}

      {tab === 'coupons' && (
        coupons.isLoading ? <Skeleton className="h-64" /> :
        !coupons.data?.length ? <EmptyState title={t('common.empty')} /> :
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-2 text-xs uppercase tracking-wide text-fg-muted">
              <tr>
                <th className="px-4 py-3 text-start">{t('admin.coupons.code')}</th>
                <th className="px-4 py-3 text-start">{t('admin.products.basePrice')}</th>
                <th className="px-4 py-3 text-start">{t('admin.coupons.used')}</th>
                <th className="px-4 py-3 text-start">{t('admin.coupons.limit')}</th>
                <th className="px-4 py-3 text-start">{t('common.active')}</th>
                <th className="px-4 py-3 text-end"><span className="sr-only">{t('common.edit')}</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {coupons.data.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 font-mono font-bold" dir="ltr">{c.code}</td>
                  <td className="px-4 py-3">{c.discountType === 'PERCENT' ? `${Number(c.value)}%` : formatJod(c.value, lang)}</td>
                  <td className="px-4 py-3 tabular-nums">{c.usedCount}</td>
                  <td className="px-4 py-3">{c.usageLimit ?? t('admin.coupons.unlimited')}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => toggle.mutate({ kind: 'coupons', id: c.id, isActive: !c.isActive })} className={`rounded-full px-3 py-1 text-xs font-bold ${c.isActive ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-surface-2 text-fg-muted'}`}>
                      {c.isActive ? t('common.active') : t('common.inactive')}
                    </button>
                  </td>
                  <td className="px-4 py-3"><div className="flex justify-end gap-1">
                    <button aria-label={`${t('common.edit')}: ${c.code}`} onClick={() => setEditCoupon(c)} className="rounded-full p-2 hover:bg-surface-2"><Pencil className="h-4 w-4" /></button>
                    <button aria-label={`${t('common.delete')}: ${c.code}`} onClick={() => setToDelete({ kind: 'coupons', id: c.id, label: c.code })} className="rounded-full p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950"><Trash2 className="h-4 w-4" /></button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {editOffer && <OfferEditor key={editOffer === 'new' ? 'new' : editOffer.id} offer={editOffer === 'new' ? null : editOffer} categories={categories.data ?? []} onClose={() => setEditOffer(null)} onSaved={() => { setEditOffer(null); refresh(); notify(t('common.saved'), 'success'); }} />}
      {editCoupon && <CouponEditor key={editCoupon === 'new' ? 'new' : editCoupon.id} coupon={editCoupon === 'new' ? null : editCoupon} onClose={() => setEditCoupon(null)} onSaved={() => { setEditCoupon(null); refresh(); notify(t('common.saved'), 'success'); }} />}
      <ConfirmDialog open={!!toDelete} title={t('common.confirm')} body={t('admin.products.deleteConfirm')} confirmLabel={t('common.delete')} cancelLabel={t('common.cancel')} busy={remove.isPending} onConfirm={() => toDelete && remove.mutate(toDelete)} onClose={() => setToDelete(null)} />
    </div>
  );
}

function Actions({ active, onToggle, onEdit, onDelete, t }: { active: boolean; onToggle: () => void; onEdit: () => void; onDelete: () => void; t: (k: any) => string }) {
  return (
    <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
      <button onClick={onToggle} className={`rounded-full px-3 py-1 text-xs font-bold ${active ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-surface-2 text-fg-muted'}`}>{active ? t('common.active') : t('common.inactive')}</button>
      <div className="flex gap-1">
        <button aria-label={t('common.edit')} onClick={onEdit} className="rounded-full p-2 hover:bg-surface-2"><Pencil className="h-4 w-4" /></button>
        <button aria-label={t('common.delete')} onClick={onDelete} className="rounded-full p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950"><Trash2 className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

const offerPayload = (o: AdminOffer) => ({ nameAr: o.nameAr, nameEn: o.nameEn, descriptionAr: o.descriptionAr, descriptionEn: o.descriptionEn, discountType: o.discountType, value: o.value, minOrderValue: o.minOrderValue, startsAt: o.startsAt, endsAt: o.endsAt, productIds: o.productIds, categoryIds: o.categoryIds });
const couponPayload = (c: Coupon) => ({ code: c.code, discountType: c.discountType, value: c.value, minOrderTotal: c.minOrderTotal, startsAt: c.startsAt, endsAt: c.endsAt, usageLimit: c.usageLimit == null ? null : String(c.usageLimit) });

const toLocalDate = (iso: string | null) => (iso ? iso.slice(0, 10) : '');
const toIso = (d: string) => (d ? new Date(d + 'T00:00:00+03:00').toISOString() : null);

function OfferEditor({ offer, categories, onClose, onSaved }: { offer: AdminOffer | null; categories: Category[]; onClose: () => void; onSaved: () => void }) {
  const { t, tErr } = useLang();
  const form = useForm({
    defaultValues: offer
      ? { nameAr: offer.nameAr, nameEn: offer.nameEn, descriptionAr: offer.descriptionAr, descriptionEn: offer.descriptionEn, discountType: offer.discountType, value: offer.value, minOrderValue: offer.minOrderValue, start: toLocalDate(offer.startsAt), end: toLocalDate(offer.endsAt), isActive: offer.isActive, categoryIds: offer.categoryIds }
      : { nameAr: '', nameEn: '', descriptionAr: '', descriptionEn: '', discountType: 'PERCENT' as const, value: '', minOrderValue: '0.000', start: '', end: '', isActive: true, categoryIds: [] as string[] },
  });
  const [err, setErr] = useState<string | null>(null);
  const cats = form.watch('categoryIds');
  const save = form.handleSubmit(async (v) => {
    setErr(null);
    const body = { nameAr: v.nameAr, nameEn: v.nameEn, descriptionAr: v.descriptionAr, descriptionEn: v.descriptionEn, discountType: v.discountType, value: v.value, minOrderValue: v.minOrderValue || '0', startsAt: toIso(v.start), endsAt: v.end ? new Date(v.end + 'T23:59:59+03:00').toISOString() : null, isActive: v.isActive, categoryIds: v.categoryIds, productIds: [] };
    try {
      if (offer) await api(`/admin/offers/${offer.id}`, { method: 'PATCH', body });
      else await api('/admin/offers', { method: 'POST', body });
      onSaved();
    } catch (e) { setErr(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC')); }
  });
  const req = { required: t('common.required') as string };
  return (
    <Modal open onClose={onClose} title={offer ? offer.nameEn : t('admin.offers.new')} wide>
      <form onSubmit={save} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('admin.products.nameEn')}><input className={inputClass} {...form.register('nameEn', req)} /></Field>
          <Field label={t('admin.products.nameAr')}><input className={inputClass} {...form.register('nameAr', req)} /></Field>
          <Field label={t('admin.products.descEn')}><input className={inputClass} {...form.register('descriptionEn')} /></Field>
          <Field label={t('admin.products.descAr')}><input className={inputClass} {...form.register('descriptionAr')} /></Field>
          <Field label={t('admin.coupons.code') + ' · ' + t('admin.cust.type')}>
            <select className={inputClass} {...form.register('discountType')}><option value="PERCENT">%</option><option value="FIXED">JOD</option></select>
          </Field>
          <Field label={t('admin.products.basePrice')}><input dir="ltr" inputMode="decimal" className={inputClass} {...form.register('value', { required: req.required, pattern: { value: /^\d+(\.\d{1,3})?$/, message: req.required } })} /></Field>
          <Field label={t('admin.offers.minValue')}><input dir="ltr" inputMode="decimal" className={inputClass} {...form.register('minOrderValue')} /></Field>
          <div />
          <Field label={t('admin.dates.start')}><input type="date" className={inputClass} {...form.register('start')} /></Field>
          <Field label={t('admin.dates.end')}><input type="date" className={inputClass} {...form.register('end')} /></Field>
        </div>
        <fieldset className="space-y-2">
          <legend className="mb-2 font-extrabold">{t('admin.offers.targets')}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {categories.map((c) => {
              const on = cats.includes(c.id);
              return (
                <label key={c.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${on ? 'border-brand bg-brand-50 dark:bg-brand/10' : 'border-line'}`}>
                  <input type="checkbox" className="h-4 w-4 accent-[#FFC928]" checked={on} onChange={(e) => form.setValue('categoryIds', e.target.checked ? [...cats, c.id] : cats.filter((x) => x !== c.id))} />
                  {pick(c, 'name', 'en')} · {pick(c, 'name', 'ar')}
                </label>
              );
            })}
          </div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4 accent-[#FFC928]" {...form.register('isActive')} />{t('common.active')}</label>
        {err && <p role="alert" className="text-sm font-semibold text-red-600">{err}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>{t('common.cancel')}</Button><Button type="submit" loading={form.formState.isSubmitting}>{t('common.save')}</Button></div>
      </form>
    </Modal>
  );
}

function CouponEditor({ coupon, onClose, onSaved }: { coupon: Coupon | null; onClose: () => void; onSaved: () => void }) {
  const { t, tErr } = useLang();
  const form = useForm({
    defaultValues: coupon
      ? { code: coupon.code, discountType: coupon.discountType, value: coupon.value, minOrderTotal: coupon.minOrderTotal, start: toLocalDate(coupon.startsAt), end: toLocalDate(coupon.endsAt), usageLimit: coupon.usageLimit?.toString() ?? '', isActive: coupon.isActive }
      : { code: '', discountType: 'PERCENT' as const, value: '', minOrderTotal: '0.000', start: '', end: '', usageLimit: '', isActive: true },
  });
  const [err, setErr] = useState<string | null>(null);
  const save = form.handleSubmit(async (v) => {
    setErr(null);
    const body = { code: v.code.trim().toUpperCase(), discountType: v.discountType, value: v.value, minOrderTotal: v.minOrderTotal || '0', startsAt: toIso(v.start), endsAt: v.end ? new Date(v.end + 'T23:59:59+03:00').toISOString() : null, usageLimit: v.usageLimit ? v.usageLimit : null, isActive: v.isActive };
    try {
      if (coupon) await api(`/admin/coupons/${coupon.id}`, { method: 'PATCH', body });
      else await api('/admin/coupons', { method: 'POST', body });
      onSaved();
    } catch (e) { setErr(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC')); }
  });
  const req = { required: t('common.required') as string };
  return (
    <Modal open onClose={onClose} title={coupon ? coupon.code : t('admin.coupons.new')}>
      <form onSubmit={save} noValidate className="space-y-4">
        <Field label={t('admin.coupons.code')} error={form.formState.errors.code?.message}><input dir="ltr" className={`${inputClass} uppercase`} {...form.register('code', { required: req.required, pattern: { value: /^[A-Za-z0-9_-]{3,40}$/, message: req.required } })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('admin.coupons.code')}>
            <select className={inputClass} {...form.register('discountType')}><option value="PERCENT">%</option><option value="FIXED">JOD</option></select>
          </Field>
          <Field label={t('admin.products.basePrice')}><input dir="ltr" inputMode="decimal" className={inputClass} {...form.register('value', { required: req.required })} /></Field>
          <Field label={t('admin.offers.minValue')}><input dir="ltr" inputMode="decimal" className={inputClass} {...form.register('minOrderTotal')} /></Field>
          <Field label={t('admin.coupons.limit')} hint={t('admin.coupons.unlimited')}><input dir="ltr" type="number" min={1} className={inputClass} {...form.register('usageLimit')} /></Field>
          <Field label={t('admin.dates.start')}><input type="date" className={inputClass} {...form.register('start')} /></Field>
          <Field label={t('admin.dates.end')}><input type="date" className={inputClass} {...form.register('end')} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4 accent-[#FFC928]" {...form.register('isActive')} />{t('common.active')}</label>
        {err && <p role="alert" className="text-sm font-semibold text-red-600">{err}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>{t('common.cancel')}</Button><Button type="submit" loading={form.formState.isSubmitting}>{t('common.save')}</Button></div>
      </form>
    </Modal>
  );
}
