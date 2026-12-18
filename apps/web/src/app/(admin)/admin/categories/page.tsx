'use client';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, Eye, EyeOff } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { useToast } from '@/providers/toast';
import { api, ApiError } from '@/lib/api';
import { Category } from '@/lib/queries';
import { pick } from '@/lib/format';
import { Button, Card, ConfirmDialog, EmptyState, Field, inputClass, Modal, Skeleton, Badge } from '@/components/ui';

interface Form { nameAr: string; nameEn: string; sortOrder: number; isActive: boolean }

export default function AdminCategoriesPage() {
  const { t, lang, tErr } = useLang();
  const { notify } = useToast();
  const qc = useQueryClient();
  // Admin needs inactive categories too, so this list is fetched from the admin endpoint.
  const adminList = useQuery<Array<Category & { isActive: boolean; _count?: { products: number } }>>({ queryKey: ['admin-categories'], queryFn: () => api('/admin/categories') });
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [toDelete, setToDelete] = useState<Category | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['admin-categories'] }); qc.invalidateQueries({ queryKey: ['categories'] }); };

  const toggle = useMutation({
    mutationFn: (c: { id: string; isActive: boolean }) => api(`/admin/categories/${c.id}`, { method: 'PATCH', body: { isActive: c.isActive } }),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/admin/categories/${id}`, { method: 'DELETE' }),
    onSuccess: () => { setToDelete(null); refresh(); notify(t('common.deleted'), 'success'); },
    onError: (e) => notify(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC'), 'error'),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-black">{t('admin.categories')}</h1>
        <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden /> {t('admin.cats.new')}</Button>
      </div>
      {adminList.isLoading && <Skeleton className="h-64" />}
      {adminList.data && adminList.data.length === 0 && <EmptyState title={t('common.empty')} />}
      <ul className="grid gap-3 md:grid-cols-2">
        {adminList.data?.map((c) => (
          <li key={c.id}>
            <Card className={`flex items-center justify-between gap-4 p-5 ${c.isActive ? '' : 'opacity-70'}`}>
              <div className="min-w-0">
                <p className="font-extrabold">{pick(c, 'name', lang)}</p>
                <p className="text-sm text-fg-muted">{lang === 'ar' ? c.nameEn : c.nameAr} · {t('admin.cats.sort')}: {c.sortOrder} · <Badge tone="muted">{c._count?.products ?? 0}</Badge></p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button aria-label={c.isActive ? t('common.inactive') : t('common.active')} onClick={() => toggle.mutate({ id: c.id, isActive: !c.isActive })} className="rounded-full p-2 hover:bg-surface-2">
                  {c.isActive ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
                <button aria-label={`${t('common.edit')}: ${c.nameEn}`} onClick={() => setEditing(c)} className="rounded-full p-2 hover:bg-surface-2"><Pencil className="h-4 w-4" /></button>
                <button aria-label={`${t('common.delete')}: ${c.nameEn}`} onClick={() => setToDelete(c)} className="rounded-full p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950"><Trash2 className="h-4 w-4" /></button>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      {editing && <CategoryEditor key={editing === 'new' ? 'new' : editing.id} category={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); notify(t('common.saved'), 'success'); }} />}

      <ConfirmDialog
        open={!!toDelete}
        title={t('common.confirm')}
        body={t('admin.cats.deleteConfirm')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        busy={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}

function CategoryEditor({ category, onClose, onSaved }: { category: (Category & { isActive?: boolean }) | null; onClose: () => void; onSaved: () => void }) {
  const { t, tErr } = useLang();
  const form = useForm<Form>({ defaultValues: category ? { nameAr: category.nameAr, nameEn: category.nameEn, sortOrder: category.sortOrder, isActive: category.isActive ?? true } : { nameAr: '', nameEn: '', sortOrder: 0, isActive: true } });
  const [err, setErr] = useState<string | null>(null);
  const save = form.handleSubmit(async (v) => {
    setErr(null);
    try {
      if (category) await api(`/admin/categories/${category.id}`, { method: 'PATCH', body: { ...v, sortOrder: Number(v.sortOrder) } });
      else await api('/admin/categories', { method: 'POST', body: { ...v, sortOrder: Number(v.sortOrder) } });
      onSaved();
    } catch (e) {
      setErr(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC'));
    }
  });
  const req = { required: t('common.required') as string };
  return (
    <Modal open onClose={onClose} title={category ? category.nameEn : t('admin.cats.new')}>
      <form onSubmit={save} noValidate className="space-y-4">
        <Field label={t('admin.products.nameEn')} error={form.formState.errors.nameEn?.message}><input className={inputClass} {...form.register('nameEn', req)} /></Field>
        <Field label={t('admin.products.nameAr')} error={form.formState.errors.nameAr?.message}><input className={inputClass} {...form.register('nameAr', req)} /></Field>
        <Field label={t('admin.cats.sort')}><input type="number" dir="ltr" min={0} className={inputClass} {...form.register('sortOrder', { valueAsNumber: true })} /></Field>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4 accent-[#FFC928]" {...form.register('isActive')} />{t('common.active')}</label>
        {err && <p role="alert" className="text-sm font-semibold text-red-600">{err}</p>}
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose} type="button">{t('common.cancel')}</Button><Button type="submit" loading={form.formState.isSubmitting}>{t('common.save')}</Button></div>
      </form>
    </Modal>
  );
}
