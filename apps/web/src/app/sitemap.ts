import type { MetadataRoute } from 'next';
import { API_URL, SITE_URL } from '@/lib/config';

const STATIC = ['', '/menu', '/offers', '/about', '/contact', '/track'];

/** Product URLs come from the live API. If the API is unreachable, only static pages are listed. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = STATIC.map((p) => ({ url: `${SITE_URL}${p}`, lastModified: now }));
  try {
    const res = await fetch(`${API_URL}/products?pageSize=100`, { next: { revalidate: 3600 } });
    if (res.ok) {
      const body = (await res.json()) as { items?: Array<{ slug: string; updatedAt?: string }> };
      for (const p of body.items ?? []) {
        entries.push({ url: `${SITE_URL}/menu/${p.slug}`, lastModified: p.updatedAt ? new Date(p.updatedAt) : now });
      }
    }
  } catch {
    // API unavailable at build/request time: keep the static entries only.
  }
  return entries;
}
