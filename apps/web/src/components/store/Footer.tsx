'use client';
import Link from 'next/link';
import { useLang } from '@/providers/lang';
import { useSettings } from '@/lib/queries';
import { Logo } from '../Logo';

export function Footer() {
  const { t, lang } = useLang();
  const { data: s } = useSettings();
  const year = new Date().getFullYear();
  return (
    <footer className="mt-24 bg-ink text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-3">
        <div className="space-y-4">
          <Logo size={56} />
          <p className="max-w-xs text-sm text-white/70">{s ? (lang === 'ar' ? s.descriptionAr : s.descriptionEn) : ''}</p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-2 text-sm font-semibold">
          {[['/', 'nav.home'], ['/menu', 'nav.menu'], ['/offers', 'nav.offers'], ['/track', 'nav.track'], ['/about', 'nav.about'], ['/contact', 'nav.contact']].map(([href, k]) => (
            <Link key={href} href={href} className="text-white/80 hover:text-brand">{t(k as any)}</Link>
          ))}
        </nav>
        <div className="space-y-2 text-sm text-white/80">
          {s?.phone && <p dir="ltr" className={lang === 'ar' ? 'text-end' : ''}>{s.phone}</p>}
          {s?.googleMapsUrl && <a href={s.googleMapsUrl} target="_blank" rel="noopener noreferrer" className="block hover:text-brand">{t('contact.map')}</a>}
          {s?.socialLinks && Object.entries(s.socialLinks).map(([k, url]) => (
            <a key={k} href={url} target="_blank" rel="noopener noreferrer" className="block capitalize hover:text-brand">{k}</a>
          ))}
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-white/50">© {year} Shawarma Family</div>
    </footer>
  );
}
