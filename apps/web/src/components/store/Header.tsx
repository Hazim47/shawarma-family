'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, ShoppingBag, Sun, Moon, Globe, User } from 'lucide-react';
import { useLang } from '@/providers/lang';
import { useTheme } from '@/providers/theme';
import { useCart } from '@/providers/cart';
import { Logo } from '../Logo';
import { MessageKey } from '@/i18n/messages';

const NAV: Array<{ href: string; key: MessageKey }> = [
  { href: '/', key: 'nav.home' },
  { href: '/menu', key: 'nav.menu' },
  { href: '/offers', key: 'nav.offers' },
  { href: '/about', key: 'nav.about' },
  { href: '/contact', key: 'nav.contact' },
];

export function Header() {
  const { t, lang, toggle } = useLang();
  const { theme, toggle: toggleTheme } = useTheme();
  const { count, setDrawerOpen } = useCart();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => setOpen(false), [pathname]);

  return (
    <header className={`sticky top-0 z-40 transition-all duration-300 ${scrolled ? 'bg-page/85 shadow-card backdrop-blur-md' : 'bg-transparent'}`}>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 font-extrabold">
          <Logo size={40} />
          <span className="hidden text-base sm:inline">{lang === 'ar' ? 'شاورما فاميلي' : 'Shawarma Family'}</span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {NAV.map((n) => {
            const active = pathname === n.href;
            return (
              <Link key={n.href} href={n.href} aria-current={active ? 'page' : undefined} className={`relative rounded-full px-4 py-2 text-sm font-semibold transition-colors hover:text-brand-600 dark:hover:text-brand ${active ? 'text-fg' : 'text-fg-muted'}`}>
                {t(n.key)}
                {active && <motion.span layoutId="nav-pill" className="absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full bg-brand" />}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2">
          <button onClick={toggle} aria-label={lang === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'} className="flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-bold hover:bg-surface-2">
            <Globe className="h-4 w-4" aria-hidden /> <span>{t('nav.language')}</span>
          </button>
          <button onClick={toggleTheme} aria-label={theme === 'dark' ? t('nav.theme.light') : t('nav.theme.dark')} className="grid h-10 w-10 place-items-center rounded-full hover:bg-surface-2">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={theme} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.2 }}>
                {theme === 'dark' ? <Sun className="h-5 w-5" aria-hidden /> : <Moon className="h-5 w-5" aria-hidden />}
              </motion.span>
            </AnimatePresence>
          </button>
          <Link href="/account" aria-label={t('nav.account')} className="hidden h-10 w-10 place-items-center rounded-full hover:bg-surface-2 sm:grid">
            <User className="h-5 w-5" aria-hidden />
          </Link>
          <button onClick={() => setDrawerOpen(true)} aria-label={`${t('nav.cart')} (${count})`} className="relative grid h-10 w-10 place-items-center rounded-full hover:bg-surface-2">
            <ShoppingBag className="h-5 w-5" aria-hidden />
            <AnimatePresence>
              {count > 0 && (
                <motion.span key="badge" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute -end-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[11px] font-extrabold text-ink">
                  {count}
                </motion.span>
              )}
            </AnimatePresence>
          </button>
          <button onClick={() => setOpen(true)} aria-label={t('nav.open')} aria-expanded={open} className="grid h-10 w-10 place-items-center rounded-full hover:bg-surface-2 lg:hidden">
            <Menu className="h-5 w-5" aria-hidden />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 bg-black/60 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label={t('nav.open')}
              onClick={(e) => e.stopPropagation()}
              initial={{ x: lang === 'ar' ? 320 : -320 }}
              animate={{ x: 0 }}
              exit={{ x: lang === 'ar' ? 320 : -320 }}
              transition={{ type: 'spring', stiffness: 320, damping: 34 }}
              className="absolute inset-y-0 end-0 flex w-72 flex-col gap-2 bg-surface p-6 shadow-card"
            >
              <div className="mb-4 flex items-center justify-between">
                <Logo size={36} />
                <button onClick={() => setOpen(false)} aria-label={t('nav.close')} className="rounded-full p-2 hover:bg-surface-2"><X className="h-5 w-5" /></button>
              </div>
              {[...NAV, { href: '/track', key: 'nav.track' as MessageKey }, { href: '/account', key: 'nav.account' as MessageKey }].map((n, i) => (
                <motion.div key={n.href} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * i }}>
                  <Link href={n.href} className="block rounded-xl px-4 py-3 text-base font-bold hover:bg-surface-2">{t(n.key)}</Link>
                </motion.div>
              ))}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
