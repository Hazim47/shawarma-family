import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Shawarma Family · شاورما فاميلي',
    short_name: 'Shawarma Family',
    description: 'Order fresh shawarma online. شاورما طازجة تُحضَّر بالطريقة التقليدية.',
    start_url: '/',
    display: 'standalone',
    background_color: '#F7F7F5',
    theme_color: '#FFC928',
    lang: 'ar',
    dir: 'rtl',
    icons: [{ src: '/icon.png', sizes: 'any', type: 'image/png' }],
  };
}
