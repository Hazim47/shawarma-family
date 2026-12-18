'use client';

import { useEffect } from 'react';

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-bold">حدث خطأ غير متوقع · Something went wrong</h1>
      <button onClick={reset} className="rounded-xl bg-brand-500 px-5 py-3 font-semibold text-ink">إعادة المحاولة · Try again</button>
    </main>
  );
}
