'use client';
import { useLang } from '@/providers/lang';
import { Card } from '@/components/ui';
import { useSettings } from '@/lib/queries';
import { Logo } from '@/components/Logo';

export default function AboutPage() {
  const { t, lang } = useLang();
  const { data: s } = useSettings();
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6">
      <Card className="flex flex-col items-center gap-6 p-10 text-center">
        <Logo size={140} />
        <h1 className="text-4xl font-black">{t('about.title')}</h1>
        <p className="text-lg text-fg-muted">{s ? (lang === 'ar' ? s.descriptionAr : s.descriptionEn) : t('about.body')}</p>
      </Card>
    </div>
  );
}
