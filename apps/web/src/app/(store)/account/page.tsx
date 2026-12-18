'use client';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Eye, EyeOff } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { useLang } from '@/providers/lang';
import { useAuth } from '@/providers/auth';
import { useCart } from '@/providers/cart';
import { useToast } from '@/providers/toast';
import { api, ApiError } from '@/lib/api';
import { formatDate, formatJod } from '@/lib/format';
import { Button, Card, EmptyState, Field, inputClass, Skeleton, ConfirmDialog, Modal, LinkButton } from '@/components/ui';
import { MessageKey } from '@/i18n/messages';

export default function AccountPage() {
  const { user, ready } = useAuth();
  const { t } = useLang();
  if (!ready) return <div className="mx-auto max-w-3xl px-4 py-10"><Skeleton className="h-96" /></div>;
  if (!user) return <AuthForms />;
  if (user.role === 'ADMIN') return <div className="mx-auto max-w-3xl px-4 py-10"><EmptyState title={t('admin.forbidden')} action={<LinkButton href="/admin">{t('nav.admin')}</LinkButton>} /></div>;
  return <Dashboard />;
}

const loginSchema = z.object({ email: z.string().trim().email(), password: z.string().min(1) });
type LoginValues = z.infer<typeof loginSchema>;

function AuthForms() {
  const { t, tErr, lang } = useLang();
  const { login, register: registerUser } = useAuth();
  const { token } = useCart();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const schema = z.object({
    email: z.string().trim().email(lang === 'ar' ? 'بريد غير صحيح' : 'Invalid email'),
    password: z.string().min(mode === 'register' ? 10 : 1, lang === 'ar' ? 'لا تقل عن 10 أحرف' : 'At least 10 characters'),
    fullName: z.string().trim().min(2, t('checkout.minLength')).optional(),
    phone: z.string().trim().regex(/^\+?[0-9]{7,15}$/, t('checkout.phoneInvalid')).optional(),
  });

  const form = useForm<{ email: string; password: string; fullName?: string; phone?: string }>({ resolver: zodResolver(schema) as any, mode: 'onBlur' });
  const onSubmit = form.handleSubmit(async (v) => {
    setError(null);
    try {
      if (mode === 'login') await login(v.email, v.password);
      else {
        if (!v.fullName || !v.phone) return setError(t('checkout.minLength'));
        await registerUser({ email: v.email, password: v.password, fullName: v.fullName, phone: v.phone });
      }
    } catch (e) {
      setError(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC'));
    }
  });

  return (
    <div className="mx-auto max-w-md space-y-6 px-4 py-12 sm:px-6">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="flex flex-col items-center gap-4">
        <Logo size={72} intro hover />
        <h1 className="text-center text-3xl font-black">{mode === 'login' ? t('account.login') : t('account.register')}</h1>
      </motion.div>
      <Card className="space-y-5 p-6">
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          {mode === 'register' && (
            <>
              <Field label={t('checkout.fullName')} error={form.formState.errors.fullName?.message}><input className={inputClass} {...form.register('fullName')} /></Field>
              <Field label={t('checkout.phone')} error={form.formState.errors.phone?.message}><input dir="ltr" type="tel" className={inputClass} {...form.register('phone')} /></Field>
            </>
          )}
          <Field label={t('account.email')} error={form.formState.errors.email?.message}><input dir="ltr" type="email" autoComplete="email" className={inputClass} {...form.register('email')} /></Field>
          <Field label={t('account.password')} error={form.formState.errors.password?.message}>
            <div className="relative">
              <input dir="ltr" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} className={`${inputClass} pe-11`} {...form.register('password')} />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? (lang === 'ar' ? 'إخفاء كلمة المرور' : 'Hide password') : (lang === 'ar' ? 'إظهار كلمة المرور' : 'Show password')}
                aria-pressed={showPassword}
                className="absolute inset-y-0 end-0 grid w-11 place-items-center text-fg-muted hover:text-brand-600 dark:hover:text-brand"
              >
                {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
              </button>
            </div>
          </Field>
          {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
          <Button type="submit" block loading={form.formState.isSubmitting}>{mode === 'login' ? t('account.login') : t('account.register')}</Button>
        </form>
        <p className="text-center text-sm text-fg-muted">
          {mode === 'login' ? t('account.noAccount') : t('account.haveAccount')}{' '}
          <button className="font-bold text-fg underline" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }}>
            {mode === 'login' ? t('account.register') : t('account.login')}
          </button>
        </p>
        {token && <p className="text-center text-xs text-fg-muted">{t('account.guestHint')}</p>}
      </Card>
    </div>
  );
}

interface Profile { id: string; fullName: string; phone: string; email: string; addresses: Address[] }
interface Address { id: string; label: string | null; area: string; street: string; building: string | null; apartment: string | null; notes: string | null }
interface OrderRow { id: string; orderNumber: string; status: string; orderType: string; total: string; createdAt: string }

function Dashboard() {
  const { t, lang, tErr } = useLang();
  const { logout, user } = useAuth();
  const { token, setToken, setDrawerOpen } = useCart();
  const { notify } = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'orders' | 'profile' | 'addresses'>('orders');

  const profile = useQuery<Profile, ApiError>({ queryKey: ['me'], queryFn: () => api<Profile>('/customers/me') });
  const orders = useQuery<OrderRow[], ApiError>({ queryKey: ['my-orders'], queryFn: () => api<OrderRow[]>('/orders/me') });

  const reorder = useMutation({
    mutationFn: (id: string) => api<{ cartToken: string; added: string[]; skipped: Array<{ name: string }> }>(`/orders/me/${id}/reorder`, { method: 'POST', cartToken: token }),
    onSuccess: (res) => {
      setToken(res.cartToken);
      qc.invalidateQueries({ queryKey: ['cart'] });
      if (res.added.length) notify(t('account.reorderAdded', { n: res.added.length }), 'success');
      if (res.skipped.length) notify(t('account.reorderSkipped', { names: res.skipped.map((s) => s.name).join(', ') }), 'info');
      setDrawerOpen(true);
    },
    onError: (e) => notify(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC'), 'error'),
  });

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black">{t('account.welcome')}</h1>
          <p className="text-sm text-fg-muted" dir="ltr">{user?.email}</p>
        </div>
        <Button variant="outline" onClick={() => logout()}>{t('common.logout')}</Button>
      </div>
      <div role="tablist" className="flex gap-2 border-b border-line">
        {(['orders', 'profile', 'addresses'] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-4 py-3 text-sm font-bold ${tab === k ? 'border-brand text-fg' : 'border-transparent text-fg-muted'}`}>
            {t(k === 'orders' ? 'account.orders' : k === 'profile' ? 'account.profile' : 'account.addresses')}
          </button>
        ))}
      </div>

      {tab === 'orders' && (
        orders.isLoading ? <Skeleton className="h-40" /> :
        !orders.data?.length ? <EmptyState title={t('account.noOrders')} /> :
        <ul className="space-y-3">
          {orders.data.map((o) => (
            <li key={o.id}>
              <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <p className="font-mono font-bold" dir="ltr">{o.orderNumber}</p>
                  <p className="text-xs text-fg-muted">{formatDate(o.createdAt, lang)} · {t(`status.${o.status}` as MessageKey)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-extrabold">{formatJod(o.total, lang)}</span>
                  <Button variant="outline" loading={reorder.isPending && reorder.variables === o.id} onClick={() => reorder.mutate(o.id)}>{t('account.reorder')}</Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {tab === 'profile' && profile.data && <ProfileForm profile={profile.data} />}
      {tab === 'addresses' && profile.data && <Addresses addresses={profile.data.addresses} />}
    </div>
  );
}

const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^\+?[0-9]{7,15}$/),
});

function ProfileForm({ profile }: { profile: Profile }) {
  const { t, tErr } = useLang();
  const { notify } = useToast();
  const qc = useQueryClient();
  const form = useForm({ resolver: zodResolver(profileSchema), defaultValues: { fullName: profile.fullName, phone: profile.phone } });
  const save = form.handleSubmit(async (v) => {
    try {
      await api('/customers/me', { method: 'PATCH', body: v });
      await qc.invalidateQueries({ queryKey: ['me'] });
      notify(t('account.saved'), 'success');
    } catch (e) {
      notify(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC'), 'error');
    }
  });
  return (
    <Card className="max-w-lg p-6">
      <form onSubmit={save} noValidate className="space-y-5">
        <Field label={t('checkout.fullName')} error={form.formState.errors.fullName?.message}><input className={inputClass} {...form.register('fullName')} /></Field>
        <Field label={t('checkout.phone')} error={form.formState.errors.phone?.message}><input dir="ltr" className={inputClass} {...form.register('phone')} /></Field>
        <Button type="submit" loading={form.formState.isSubmitting}>{t('common.save')}</Button>
      </form>
    </Card>
  );
}

const addressSchema = z.object({
  label: z.string().trim().max(40).optional(),
  area: z.string().trim().min(2).max(80),
  street: z.string().trim().min(3).max(200),
  building: z.string().trim().max(60).optional(),
  apartment: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(300).optional(),
});
type AddressValues = z.infer<typeof addressSchema>;

function Addresses({ addresses }: { addresses: Address[] }) {
  const { t, tErr } = useLang();
  const { notify } = useToast();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Address | 'new' | null>(null);
  const [toDelete, setToDelete] = useState<Address | null>(null);
  const form = useForm<AddressValues>({ resolver: zodResolver(addressSchema) });

  const openEditor = (a: Address | 'new') => {
    setEditing(a);
    form.reset(a === 'new' ? { area: '', street: '', label: '', building: '', apartment: '', notes: '' } : { ...a, label: a.label ?? '', building: a.building ?? '', apartment: a.apartment ?? '', notes: a.notes ?? '' });
  };

  const save = form.handleSubmit(async (v) => {
    try {
      if (editing === 'new') await api('/customers/me/addresses', { method: 'POST', body: v });
      else if (editing) await api(`/customers/me/addresses/${(editing as Address).id}`, { method: 'PUT', body: v });
      await qc.invalidateQueries({ queryKey: ['me'] });
      setEditing(null);
      notify(t('account.saved'), 'success');
    } catch (e) {
      notify(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC'), 'error');
    }
  });

  const remove = async () => {
    if (!toDelete) return;
    try {
      await api(`/customers/me/addresses/${toDelete.id}`, { method: 'DELETE' });
      await qc.invalidateQueries({ queryKey: ['me'] });
      setToDelete(null);
      notify(t('common.deleted'), 'success');
    } catch (e) {
      notify(e instanceof ApiError ? tErr(e.code, e.message) : t('errors.GENERIC'), 'error');
    }
  };

  return (
    <div className="space-y-4">
      <Button onClick={() => openEditor('new')}>{t('account.addAddress')}</Button>
      {addresses.length === 0 && <EmptyState title={t('common.empty')} />}
      <ul className="grid gap-3 sm:grid-cols-2">
        {addresses.map((a) => (
          <li key={a.id}>
            <Card className="space-y-2 p-5">
              <p className="font-bold">{a.label || a.area}</p>
              <p className="text-sm text-fg-muted">{a.area} · {a.street}{a.building ? ` · ${a.building}` : ''}{a.apartment ? ` / ${a.apartment}` : ''}</p>
              <div className="flex gap-4 pt-2 text-sm font-semibold">
                <button onClick={() => openEditor(a)} className="text-brand-600 hover:underline dark:text-brand">{t('common.edit')}</button>
                <button onClick={() => setToDelete(a)} className="text-red-600 hover:underline">{t('common.delete')}</button>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={t('account.addresses')}>
        <form onSubmit={save} noValidate className="space-y-4">
          <Field label={t('common.optional')}><input className={inputClass} {...form.register('label')} /></Field>
          <Field label={t('checkout.area')} error={form.formState.errors.area?.message}><input className={inputClass} {...form.register('area')} /></Field>
          <Field label={t('checkout.street')} error={form.formState.errors.street?.message}><input className={inputClass} {...form.register('street')} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('checkout.building')}><input className={inputClass} {...form.register('building')} /></Field>
            <Field label={t('checkout.apartment')}><input className={inputClass} {...form.register('apartment')} /></Field>
          </div>
          <Button type="submit" block loading={form.formState.isSubmitting}>{t('common.save')}</Button>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        title={t('admin.deleteConfirmTitle')}
        body={t('account.deleteAddressConfirm')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={remove}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}
