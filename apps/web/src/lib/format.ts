import type { Lang } from '@/i18n/messages';

/** Money arrives as a 3-decimal string from the API. Formatting never goes through floats. */
export function formatJod(value: string | number | null | undefined, lang: Lang = 'en'): string {
  if (value === null || value === undefined || value === '') return '';
  const s = typeof value === 'number' ? value.toFixed(3) : value;
  const [whole, frac = '000'] = s.split('.');
  const grouped = lang === 'ar' ? whole : whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${grouped}.${frac.padEnd(3, '0')} JOD`;
}

/** Integer fils (1 JOD = 1000 fils) to a 3-decimal JOD string, using integer math only. */
export function filsToJodString(fils: number): string {
  const sign = fils < 0 ? '-' : '';
  const abs = Math.abs(Math.round(fils));
  return `${sign}${Math.floor(abs / 1000)}.${String(abs % 1000).padStart(3, '0')}`;
}

/** Pick the localized field of an object: `pick(p, 'name', 'ar')` -> p.nameAr. */
export function pick<T extends object>(obj: T, base: string, lang: Lang): string {
  const key = `${base}${lang === 'ar' ? 'Ar' : 'En'}` as keyof T;
  return String(obj[key] ?? '');
}

export function formatDate(iso: string | Date, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-JO' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Amman',
  }).format(new Date(iso));
}

export const toFilsStr = (value: string): number => {
  const [w, f = ''] = value.split('.');
  return Number(w) * 1000 + Number(f.padEnd(3, '0'));
};
