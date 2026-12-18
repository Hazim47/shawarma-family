import Image from 'next/image';

/** Real photo when one exists; otherwise the restaurant logo on a brand gradient (never a stock or invented photo). */
export function ProductImage({ src, alt, sizes = '(max-width: 768px) 100vw, 33vw', priority = false }: { src: string | null; alt: string; sizes?: string; priority?: boolean }) {
  if (src) {
    return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover transition-transform duration-500 group-hover:scale-105" />;
  }
  return (
    <div className="relative h-full w-full bg-gradient-to-br from-brand-400 via-brand to-brand-600" role="img" aria-label={alt}>
      <Image src="/brand/logo.png" alt="" fill sizes={sizes} className="object-contain p-[16%] opacity-90" />
    </div>
  );
}
