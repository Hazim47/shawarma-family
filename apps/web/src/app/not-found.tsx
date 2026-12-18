import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-6xl font-black text-brand-500">404</p>
      <h1 className="text-2xl font-bold">الصفحة غير موجودة · Page not found</h1>
      <Link href="/" className="rounded-xl bg-brand-500 px-5 py-3 font-semibold text-ink">الرئيسية · Home</Link>
    </main>
  );
}
