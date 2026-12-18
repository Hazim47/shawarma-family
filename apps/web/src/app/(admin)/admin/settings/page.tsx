'use client';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLang } from '@/providers/lang';
import { useToast } from '@/providers/toast';
import { api, ApiError } from '@/lib/api';
import { Settings } from '@/lib/queries';
import { Button, Card, Field, inputClass, Skeleton } from '@/components/ui';

interface Form {
  nameAr: string; nameEn: string; descriptionAr: string; descriptionEn: string; logoUrl: string;
  phone: string; whatsappNumber: string; addressAr: string; addressEn: string; googleMapsUrl: string;
  deliveryFee: string; minimumOrder: string; estimatedPrepMinutes: number;
  workingHours: string; socialLinks: string; isOpen: boolean; closedMessageAr: string; closedMessageEn: string;
}

export default function AdminSettingsPage() {
  const { t, tErr } = useLang();
  const { notify } = useToast();
  const qc = useQueryClient();
  const settings = useQuery<Settings, ApiError>({ queryKey: ['settings'], queryFn: () => api('/settings', { auth: false }) });
  const [jsonError, setJsonError] = useState<string | null>(null);
  const form = useForm<Form>();

  useEffect(() => {
    const s = settings.data;
    if (!s) return;
    form.reset({
      nameAr: s.nameAr, nameEn: s.nameEn, descriptionAr: s.descriptionAr, descriptionEn: s.descriptionEn, logoUrl: s.logoUrl ?? '',
      phone: s.phone ?? '', whatsappNumber: s.whatsappNumber ?? '', addressAr: s.addressAr ?? '', addressEn: s.addressEn ?? '', googleMapsUrl: s.googleMapsUrl ?? '',
      deliveryFee: s.deliveryFee, minimumOrder: s.minimumOrder, estimatedPrepMinutes: s.estimatedPrepMinutes,
      workingHours: JSON.stringify(s.workingHours ?? {}, null, 2), socialLinks: JSON.stringify(s.socialLinks ?? {}, null, 2),
      isOpen: s.isOpen, closedMessageAr: s.closedMessageAr ?? '', closedMessageEn: s.closedMessageEn ?? '',
    });
    // form.reset is stable for the lifetime of the component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.data]);

  const save = form.handleSubmit(async (v) => {
    setJsonError(null);
    let workingHours: unknown, socialLinks: unknown;
    try { workingHours = JSON.parse(v.workingHours || '{}'); socialLinks = JSON.parse(v.socialLinks || '{}'); }
    catch { setJsonError('JSON'); return; }
    const body = {
      ...v,
      phone: v.phone || null, whatsappNumber: v.whatsappNumber || null, addressAr: v.addressAr || null, addressEn: v.addressEn || null,
      googleMapsUrl: v.googleMapsUrl || null, logoUrl: v.logoUrl || null, closedMessageAr: v.closedMessageAr || null, closedMessageEn: v.closedMessageEn || null,
      estimatedPrepMinutes: Number(v.estimatedPrepMinutes), workingHours, socialLinks,
    };
    try {
      await api('/admin/settings', { method: 'PATCH', body: body as any });
      await qc.invalidateQueries({ queryKey: ['settings'] });
      notify(t('common.saved'), 'success');
    } catch (e) {
      notify(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC'), 'error');
    }
  });

  if (settings.isLoading) return <Skeleton className="h-[600px]" />;
  const req = { required: t('common.required') as string };
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-black">{t('admin.settings')}</h1>
      <form onSubmit={save} noValidate className="space-y-6">
        <Card className="space-y-4 p-6">
          <label className="flex items-center justify-between gap-4 rounded-xl bg-surface-2 p-4">
            <span><span className="block font-extrabold">{t('admin.settings.open')}</span><span className="text-sm text-fg-muted">{t('checkout.closed')}</span></span>
            <input type="checkbox" className="h-6 w-11 accent-[#FFC928]" {...form.register('isOpen')} aria-label={t('admin.settings.open')} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('admin.products.nameEn')}><input className={inputClass} {...form.register('nameEn', req)} /></Field>
            <Field label={t('admin.products.nameAr')}><input className={inputClass} {...form.register('nameAr', req)} /></Field>
            <Field label={t('admin.products.descEn')}><textarea rows={2} className={inputClass} {...form.register('descriptionEn')} /></Field>
            <Field label={t('admin.products.descAr')}><textarea rows={2} className={inputClass} {...form.register('descriptionAr')} /></Field>
            <Field label={t('contact.phone')}><input dir="ltr" className={inputClass} {...form.register('phone')} /></Field>
            <Field label={t('contact.whatsapp')}><input dir="ltr" className={inputClass} {...form.register('whatsappNumber')} /></Field>
            <Field label={`${t('contact.address')} (EN)`}><input className={inputClass} {...form.register('addressEn')} /></Field>
            <Field label={`${t('contact.address')} (AR)`}><input className={inputClass} {...form.register('addressAr')} /></Field>
            <Field label={t('contact.map')}><input dir="ltr" type="url" className={inputClass} {...form.register('googleMapsUrl')} /></Field>
            <Field label="Logo URL"><input dir="ltr" type="url" className={inputClass} {...form.register('logoUrl')} /></Field>
            <Field label={t('common.delivery')}><input dir="ltr" inputMode="decimal" className={inputClass} {...form.register('deliveryFee')} /></Field>
            <Field label={t('checkout.minOrder')}><input dir="ltr" inputMode="decimal" className={inputClass} {...form.register('minimumOrder')} /></Field>
            <Field label={t('product.prepTime')}><input dir="ltr" type="number" min={0} className={inputClass} {...form.register('estimatedPrepMinutes', { valueAsNumber: true })} /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('admin.settings.closedMsg') + ' (EN)'}><input className={inputClass} {...form.register('closedMessageEn')} /></Field>
            <Field label={t('admin.settings.closedMsg') + ' (AR)'}><input className={inputClass} {...form.register('closedMessageAr')} /></Field>
          </div>
        </Card>
        <Card className="space-y-4 p-6">
          <Field label={t('admin.settings.hours')} error={jsonError ? 'JSON' : undefined} hint='{"sunday":{"open":"10:00","close":"23:00"}}'>
            <textarea rows={5} dir="ltr" className={`${inputClass} font-mono text-xs`} {...form.register('workingHours')} />
          </Field>
          <Field label={t('admin.settings.social')} hint='{"instagram":"https://instagram.com/..."}'>
            <textarea rows={4} dir="ltr" className={`${inputClass} font-mono text-xs`} {...form.register('socialLinks')} />
          </Field>
        </Card>
        <div className="flex justify-end"><Button type="submit" loading={form.formState.isSubmitting}>{t('admin.settings.save')}</Button></div>
      </form>
    </div>
  );
}
