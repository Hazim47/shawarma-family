'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import { Eye, EyeOff } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { useAuth } from '@/providers/auth';
import { ApiError } from '@/lib/api';
import { Button, Field, inputClass } from '@/components/ui';
import { Logo } from '@/components/Logo';

export default function AdminLoginPage() {
  const { t, lang, tErr } = useLang();
  const { login } = useAuth();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const schema = z.object({ email: z.string().trim().email(), password: z.string().min(1) });
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), mode: 'onBlur' });

  const onSubmit = form.handleSubmit(async (v) => {
    setError(null);
    try {
      const user = await login(v.email, v.password);
      if (user.role !== 'ADMIN') {
        setError(t('admin.forbidden'));
        return;
      }
      router.replace('/admin');
    } catch (e) {
      setError(e instanceof ApiError ? (e.code === 'INVALID_CREDENTIALS' ? t('account.invalidCredentials') : tErr(e.code, e.message)) : t('errors.GENERIC'));
    }
  });

  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-ink px-4 py-10">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-br from-ink via-[#2a1d05] to-ink" />
      <div aria-hidden className="pointer-events-none absolute -top-32 start-1/2 h-[480px] w-[480px] -translate-x-1/2 rounded-full bg-brand/25 blur-3xl" />
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="relative w-full max-w-sm space-y-6"
      >
        <div className="flex flex-col items-center gap-3 text-center text-white">
          <Logo size={80} intro hover />
          <h1 className="text-2xl font-black">{t('admin.login')}</h1>
          <p className="text-sm text-white/70">{t('admin.loginSub')}</p>
        </div>
        <div className="rounded-xl2 border border-white/10 bg-white/5 p-6 shadow-card backdrop-blur-xl">
          <form onSubmit={onSubmit} noValidate className="space-y-5 text-white">
            <Field label={t('account.email')} error={form.formState.errors.email ? (lang === 'ar' ? 'بريد غير صحيح' : 'Invalid email') : undefined}>
              <input dir="ltr" type="email" autoComplete="username" className={`${inputClass} border-white/15 bg-white/5 text-white placeholder:text-white/40`} {...form.register('email')} />
            </Field>
            <Field label={t('account.password')}>
              <div className="relative">
                <input dir="ltr" type={showPassword ? 'text' : 'password'} autoComplete="current-password" className={`${inputClass} border-white/15 bg-white/5 pe-11 text-white`} {...form.register('password')} />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? (lang === 'ar' ? 'إخفاء كلمة المرور' : 'Hide password') : (lang === 'ar' ? 'إظهار كلمة المرور' : 'Show password')}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 end-0 grid w-11 place-items-center text-white/60 hover:text-brand"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                </button>
              </div>
            </Field>
            {error && <p role="alert" className="rounded-xl bg-red-500/15 px-3 py-2 text-sm font-semibold text-red-200">{error}</p>}
            <Button type="submit" block loading={form.formState.isSubmitting}>{t('account.login')}</Button>
          </form>
        </div>
      </motion.div>
    </div>
  );
}
