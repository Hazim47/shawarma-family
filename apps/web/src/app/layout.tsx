import type { Metadata, Viewport } from 'next';
import { Providers } from '@/providers';
import './globals.css';

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: 'Shawarma Family | شاورما فاميلي', template: '%s · Shawarma Family' },
  description: 'الشاورما إلها أهل... وأهلها Shawarma Family. Fresh shawarma, customized to your taste.',
  applicationName: 'Shawarma Family',
  openGraph: {
    type: 'website',
    siteName: 'Shawarma Family',
    title: 'Shawarma Family | شاورما فاميلي',
    description: 'Shawarma Has a Family. Welcome to Ours.',
    images: [{ url: '/brand/logo.png', width: 826, height: 856, alt: 'Shawarma Family' }],
    locale: 'ar_JO',
    alternateLocale: ['en_US'],
  },
  icons: { icon: '/brand/logo.png', apple: '/brand/logo.png' },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#FFC928' }, { media: '(prefers-color-scheme: dark)', color: '#111111' }],
  width: 'device-width',
  initialScale: 1,
};

/** Runs before paint: applies saved (or OS) theme and language to avoid a flash of the wrong theme/direction. */
const bootScript = `
(function(){try{
  var t=localStorage.getItem('sf_theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
  if(t==='dark')document.documentElement.classList.add('dark');
  var l=localStorage.getItem('sf_lang')||'ar';
  document.documentElement.lang=l;
  document.documentElement.dir=l==='ar'?'rtl':'ltr';
}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;500;600;700;800&display=swap"
        />
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
