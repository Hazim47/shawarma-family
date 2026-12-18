'use client';
import { useState, ReactNode } from 'react';
import { MotionConfig } from 'framer-motion';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LangProvider } from './lang';
import { ThemeProvider } from './theme';
import { AuthProvider } from './auth';
import { CartProvider } from './cart';
import { ToastProvider } from './toast';

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <MotionConfig reducedMotion="user">
        <LangProvider>
          <ThemeProvider>
            <ToastProvider>
              <AuthProvider>
                <CartProvider>{children}</CartProvider>
              </AuthProvider>
            </ToastProvider>
          </ThemeProvider>
        </LangProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}
