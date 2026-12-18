'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LayoutDashboard, ShoppingBag, UtensilsCrossed, Layers, SlidersHorizontal, Tag, Users, Settings, Bell, Volume2, VolumeX, LogOut, Menu as MenuIcon, Globe, Sun, Moon } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { useTheme } from '@/providers/theme';
import { useAuth } from '@/providers/auth';
import { AdminRealtimeProvider, useAdminLive } from '@/providers/admin';
import { api, getAccessTokenForSocket } from '@/lib/api';
import { Logo } from '@/components/Logo';
import { Button, Spinner } from '@/components/ui';
import { MessageKey } from '@/i18n/messages';
import { useState } from 'react';

const NAV: Array<{ href: string; key: MessageKey; icon: typeof LayoutDashboard }> = [
  { href: '/admin', key: 'admin.dashboard', icon: LayoutDashboard },
  { href: '/admin/orders', key: 'admin.orders', icon: ShoppingBag },
  { href: '/admin/products', key: 'admin.products', icon: UtensilsCrossed },
  { href: '/admin/categories', key: 'admin.categories', icon: Layers },
  { href: '/admin/customizations', key: 'admin.customizations', icon: SlidersHorizontal },
  { href: '/admin/offers', key: 'admin.offers', icon: Tag },
  { href: '/admin/customers', key: 'admin.customers', icon: Users },
  { href: '/admin/settings', key: 'admin.settings', icon: Settings },
  { href: '/admin/notifications', key: 'admin.notifications', icon: Bell },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, ready, logout } = useAuth();
  const { t, lang, toggle } = useLang();

  const isLogin = pathname === '/admin/login';

  useEffect(() => {
    if (ready && !isLogin && (!user || user.role !== 'ADMIN')) router.replace('/admin/login');
  }, [ready, user, isLogin, router]);

  if (isLogin) return <>{children}</>;
  if (!ready || !user) return <div className="grid min-h-screen place-items-center"><Spinner label={t('common.loading')} /></div>;
  if (user.role !== 'ADMIN') return null;

  return (
    <AdminRealtimeProvider token={getAccessTokenForSocket}>
      <div className="flex min-h-screen bg-page">
        <Sidebar pathname={pathname} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar onLogout={async () => { await logout(); router.replace('/admin/login'); }} lang={lang} toggleLang={toggle} />
          <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
        </div>
      </div>
    </AdminRealtimeProvider>
  );
}

function Sidebar({ pathname }: { pathname: string }) {
  const { t } = useLang();
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-1 border-e border-line bg-surface p-4 lg:flex">
      <Link href="/admin" className="mb-6 flex items-center gap-3 px-2"><Logo size={40} /><span className="font-extrabold">Admin</span></Link>
      <nav aria-label="Admin" className="flex flex-col gap-1">
        {NAV.map(({ href, key, icon: Icon }) => {
          const active = href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);
          return (
            <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold transition-colors ${active ? 'bg-brand text-ink shadow-glow' : 'text-fg-muted hover:bg-surface-2 hover:text-fg'}`}>
              <Icon className="h-5 w-5" aria-hidden /> {t(key)}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

function Topbar({ onLogout, lang, toggleLang }: { onLogout: () => void; lang: string; toggleLang: () => void }) {
  const { t } = useLang();
  const { theme, toggle } = useTheme();
  const { soundOn, toggleSound, connected } = useAdminLive();
  const { data: unread } = useQuery({ queryKey: ['admin-notifications-count'], queryFn: () => api<{ count: number }>('/admin/notifications/unread-count'), refetchInterval: 30_000 });
  const [mobile, setMobile] = useState(false);
  const pathname = usePathname();
  const close = useCallback(() => setMobile(false), []);

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur sm:px-6">
        <div className="flex items-center gap-3">
          <button onClick={() => setMobile(true)} aria-label={t('nav.open')} className="grid h-10 w-10 place-items-center rounded-full hover:bg-surface-2 lg:hidden"><MenuIcon className="h-5 w-5" /></button>
          <span className={`hidden items-center gap-2 text-xs font-bold sm:flex ${connected ? 'text-emerald-600' : 'text-fg-muted'}`}>
            <span className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-fg-muted'}`} /> {connected ? 'Live' : 'Offline'}
          </span>
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          <button onClick={toggleSound} aria-pressed={soundOn} aria-label={soundOn ? t('admin.orders.soundOn') : t('admin.orders.soundOff')} className="grid h-10 w-10 place-items-center rounded-full hover:bg-surface-2">
            {soundOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          </button>
          <button onClick={toggle} aria-label={theme === 'dark' ? t('nav.theme.light') : t('nav.theme.dark')} className="grid h-10 w-10 place-items-center rounded-full hover:bg-surface-2">
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
          <button onClick={toggleLang} className="flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-bold hover:bg-surface-2" aria-label="Language">
            <Globe className="h-4 w-4" aria-hidden /> {lang === 'ar' ? 'EN' : 'ع'}
          </button>
          <Link href="/admin/notifications" aria-label={t('admin.notifications')} className="relative grid h-10 w-10 place-items-center rounded-full hover:bg-surface-2">
            <Bell className="h-5 w-5" />
            {!!unread?.count && <span className="absolute -end-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">{unread.count}</span>}
          </Link>
          <Button variant="ghost" onClick={onLogout} className="hidden sm:inline-flex"><LogOut className="h-4 w-4" aria-hidden /> {t('common.logout')}</Button>
        </div>
      </header>
      {mobile && (
        <div className="fixed inset-0 z-50 bg-black/60 lg:hidden" onClick={close}>
          <div className="h-full w-72 overflow-y-auto bg-surface p-5" onClick={(e) => e.stopPropagation()}>
            <nav className="flex flex-col gap-1">
              {NAV.map(({ href, key, icon: Icon }) => (
                <Link key={href} href={href} onClick={close} aria-current={pathname.startsWith(href) ? 'page' : undefined} className="flex items-center gap-3 rounded-xl px-3 py-3 font-bold hover:bg-surface-2">
                  <Icon className="h-5 w-5" aria-hidden /> {t(key)}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      )}
    </>
  );
}
