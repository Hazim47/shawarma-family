'use client';
import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { useToast } from '@/providers/toast';
import { api, ApiError } from '@/lib/api';
import { ProductGroup, ProductOption } from '@/lib/queries';
import { formatJod } from '@/lib/format';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, inputClass, Modal, Skeleton } from '@/components/ui';

interface GroupForm { nameAr: string; nameEn: string; type: 'SINGLE' | 'MULTIPLE'; isRequired: boolean; minSelect: number; maxSelect: number; sortOrder: number; isActive: boolean }
interface OptionForm { nameAr: string; nameEn: string; additionalPrice: string; isAvailable: boolean }

export default function AdminCustomizationsPage() {
  const { t, lang, tErr } = useLang();
  const { notify } = useToast();
  const qc = useQueryClient();
  const groups = useQuery<ProductGroup[], ApiError>({ queryKey: ['admin-groups'], queryFn: () => api('/admin/customization-groups') });
  const [editingGroup, setEditingGroup] = useState<ProductGroup | 'new' | null>(null);
  const [optionFor, setOptionFor] = useState<{ group: ProductGroup; option: ProductOption | null } | null>(null);
  const [toDelete, setToDelete] = useState<{ kind: 'group' | 'option'; id: string; label: string } | null>(null);

  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-groups'] });
  const remove = useMutation({
    mutationFn: (d: { kind: 'group' | 'option'; id: string }) => api(d.kind === 'group' ? `/admin/customization-groups/${d.id}` : `/admin/customization-options/${d.id}`, { method: 'DELETE' }),
    onSuccess: () => { setToDelete(null); refresh(); notify(t('common.deleted'), 'success'); },
    onError: (e) => notify(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC'), 'error'),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-black">{t('admin.customizations')}</h1>
        <Button onClick={() => setEditingGroup('new')}><Plus className="h-4 w-4" aria-hidden /> {t('admin.cust.newGroup')}</Button>
      </div>
      {groups.isLoading && <Skeleton className="h-64" />}
      {groups.data?.length === 0 && <EmptyState title={t('common.empty')} />}
      <div className="grid gap-5 lg:grid-cols-2">
        {groups.data?.map((g) => (
          <Card key={g.id} className="space-y-4 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold">{g.nameEn} · {g.nameAr}</h2>
                <p className="text-sm text-fg-muted">
                  {g.type === 'SINGLE' ? t('admin.cust.single') : t('admin.cust.multiple')} · {t('admin.cust.min')} {g.minSelect} · {t('admin.cust.max')} {g.maxSelect}
                  {g.isRequired && <> · <Badge tone="ink">{t('admin.cust.required')}</Badge></>}
                </p>
              </div>
              <div className="flex gap-1">
                <button aria-label={`${t('common.edit')}: ${g.nameEn}`} onClick={() => setEditingGroup(g)} className="rounded-full p-2 hover:bg-surface-2"><Pencil className="h-4 w-4" /></button>
                <button aria-label={`${t('common.delete')}: ${g.nameEn}`} onClick={() => setToDelete({ kind: 'group', id: g.id, label: g.nameEn })} className="rounded-full p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950"><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {g.options.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span className={o.isAvailable ? '' : 'text-fg-muted line-through'}>{lang === 'ar' ? o.nameAr : o.nameEn} <span className="text-fg-muted">· {lang === 'ar' ? o.nameEn : o.nameAr}</span></span>
                  <span className="flex items-center gap-2">
                    <span className="font-semibold">{Number(o.additionalPrice) > 0 ? `+${formatJod(o.additionalPrice, lang)}` : '—'}</span>
                    <button aria-label={`${t('common.edit')}: ${o.nameEn}`} onClick={() => setOptionFor({ group: g, option: o })} className="rounded-full p-1.5 hover:bg-surface-2"><Pencil className="h-3.5 w-3.5" /></button>
                    <button aria-label={`${t('common.delete')}: ${o.nameEn}`} onClick={() => setToDelete({ kind: 'option', id: o.id, label: o.nameEn })} className="rounded-full p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950"><Trash2 className="h-3.5 w-3.5" /></button>
                  </span>
                </li>
              ))}
            </ul>
            <Button variant="outline" onClick={() => setOptionFor({ group: g, option: null })}><Plus className="h-4 w-4" aria-hidden /> {t('admin.cust.addOption')}</Button>
          </Card>
        ))}
      </div>

      {editingGroup && <GroupEditor key={editingGroup === 'new' ? 'new' : editingGroup.id} group={editingGroup === 'new' ? null : editingGroup} onClose={() => setEditingGroup(null)} onSaved={() => { setEditingGroup(null); refresh(); notify(t('common.saved'), 'success'); }} />}
      {optionFor && <OptionEditor key={optionFor.option?.id ?? 'new'} group={optionFor.group} option={optionFor.option} onClose={() => setOptionFor(null)} onSaved={() => { setOptionFor(null); refresh(); notify(t('common.saved'), 'success'); }} />}
      <ConfirmDialog open={!!toDelete} title={t('common.confirm')} body={t('admin.cust.deleteConfirm')} confirmLabel={t('common.delete')} cancelLabel={t('common.cancel')} busy={remove.isPending} onConfirm={() => toDelete && remove.mutate(toDelete)} onClose={() => setToDelete(null)} />
    </div>
  );
}

function GroupEditor({ group, onClose, onSaved }: { group: ProductGroup | null; onClose: () => void; onSaved: () => void }) {
  const { t, tErr } = useLang();
  const form = useForm<GroupForm>({
    defaultValues: group
      ? { nameAr: group.nameAr, nameEn: group.nameEn, type: group.type, isRequired: group.isRequired, minSelect: group.minSelect, maxSelect: group.maxSelect, sortOrder: 0, isActive: group.isActive }
      : { nameAr: '', nameEn: '', type: 'MULTIPLE', isRequired: false, minSelect: 0, maxSelect: 1, sortOrder: 0, isActive: true },
  });
  const [err, setErr] = useState<string | null>(null);
  const save = form.handleSubmit(async (v) => {
    setErr(null);
    const body = { ...v, minSelect: Number(v.minSelect), maxSelect: Number(v.maxSelect), sortOrder: Number(v.sortOrder) };
    try {
      if (group) await api(`/admin/customization-groups/${group.id}`, { method: 'PATCH', body });
      else await api('/admin/customization-groups', { method: 'POST', body });
      onSaved();
    } catch (e) { setErr(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC')); }
  });
  const req = { required: t('common.required') as string };
  return (
    <Modal open onClose={onClose} title={group ? group.nameEn : t('admin.cust.newGroup')}>
      <form onSubmit={save} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('admin.products.nameEn')}><input className={inputClass} {...form.register('nameEn', req)} /></Field>
          <Field label={t('admin.products.nameAr')}><input className={inputClass} {...form.register('nameAr', req)} /></Field>
          <Field label={t('admin.cust.type')}>
            <select className={inputClass} {...form.register('type')}><option value="SINGLE">{t('admin.cust.single')}</option><option value="MULTIPLE">{t('admin.cust.multiple')}</option></select>
          </Field>
          <Field label={t('admin.cats.sort')}><input type="number" dir="ltr" min={0} className={inputClass} {...form.register('sortOrder', { valueAsNumber: true })} /></Field>
          <Field label={t('admin.cust.min')}><input type="number" dir="ltr" min={0} max={20} className={inputClass} {...form.register('minSelect', { valueAsNumber: true })} /></Field>
          <Field label={t('admin.cust.max')}><input type="number" dir="ltr" min={1} max={20} className={inputClass} {...form.register('maxSelect', { valueAsNumber: true })} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4 accent-[#FFC928]" {...form.register('isRequired')} />{t('admin.cust.required')}</label>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4 accent-[#FFC928]" {...form.register('isActive')} />{t('common.active')}</label>
        {err && <p role="alert" className="text-sm font-semibold text-red-600">{err}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>{t('common.cancel')}</Button><Button type="submit" loading={form.formState.isSubmitting}>{t('common.save')}</Button></div>
      </form>
    </Modal>
  );
}

function OptionEditor({ group, option, onClose, onSaved }: { group: ProductGroup; option: ProductOption | null; onClose: () => void; onSaved: () => void }) {
  const { t, tErr } = useLang();
  const form = useForm<OptionForm>({ defaultValues: option ? { nameAr: option.nameAr, nameEn: option.nameEn, additionalPrice: option.additionalPrice, isAvailable: option.isAvailable } : { nameAr: '', nameEn: '', additionalPrice: '0.000', isAvailable: true } });
  const [err, setErr] = useState<string | null>(null);
  const save = form.handleSubmit(async (v) => {
    setErr(null);
    try {
      if (option) await api(`/admin/customization-options/${option.id}`, { method: 'PATCH', body: v });
      else await api(`/admin/customization-groups/${group.id}/options`, { method: 'POST', body: v });
      onSaved();
    } catch (e) { setErr(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC')); }
  });
  const req = { required: t('common.required') as string };
  return (
    <Modal open onClose={onClose} title={`${group.nameEn} · ${option ? option.nameEn : t('admin.cust.addOption')}`}>
      <form onSubmit={save} noValidate className="space-y-4">
        <Field label={t('admin.products.nameEn')}><input className={inputClass} {...form.register('nameEn', req)} /></Field>
        <Field label={t('admin.products.nameAr')}><input className={inputClass} {...form.register('nameAr', req)} /></Field>
        <Field label={`${t('admin.products.priceDelta')}`} hint="0.000 – 999.999"><input dir="ltr" inputMode="decimal" className={inputClass} {...form.register('additionalPrice', { required: req.required, pattern: { value: /^\d+(\.\d{1,3})?$/, message: t('common.required') as string } })} /></Field>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4 accent-[#FFC928]" {...form.register('isAvailable')} />{t('admin.products.available')}</label>
        {err && <p role="alert" className="text-sm font-semibold text-red-600">{err}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>{t('common.cancel')}</Button><Button type="submit" loading={form.formState.isSubmitting}>{t('common.save')}</Button></div>
      </form>
    </Modal>
  );
}
