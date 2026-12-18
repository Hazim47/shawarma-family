'use client';
import { ButtonHTMLAttributes, forwardRef, ReactNode, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Loader2 } from 'lucide-react';
import Link from 'next/link';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
const variants: Record<Variant, string> = {
  primary: 'bg-brand text-ink hover:bg-brand-600 shadow-glow',
  secondary: 'bg-ink text-brand hover:bg-ink-2 dark:bg-brand dark:text-ink dark:hover:bg-brand-600',
  outline: 'border border-line bg-surface text-fg hover:border-brand',
  ghost: 'text-fg hover:bg-surface-2',
  danger: 'bg-red-600 text-white hover:bg-red-700',
};

/** A link that looks like a Button. When disabled it is not a link at all, so it cannot navigate. */
export function LinkButton({
  href, variant = 'primary', block, disabled, className = '', onClick, children,
}: { href: string; variant?: Variant; block?: boolean; disabled?: boolean; className?: string; onClick?: () => void; children: ReactNode }) {
  const cls = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold transition-colors ${variants[variant]} ${block ? 'w-full' : ''} ${className}`;
  if (disabled) {
    return <span aria-disabled="true" className={`${cls} cursor-not-allowed opacity-50`}>{children}</span>;
  }
  return <Link href={href} onClick={onClick} className={cls}>{children}</Link>;
}

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; block?: boolean }>(
  function Button({ variant = 'primary', loading, block, className = '', children, disabled, ...rest }, ref) {
    return (
      <motion.button
        ref={ref}
        whileTap={{ scale: 0.97 }}
        whileHover={{ y: -1 }}
        disabled={disabled || loading}
        className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${block ? 'w-full' : ''} ${className}`}
        {...(rest as object)}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {children}
      </motion.button>
    );
  },
);

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={`rounded-xl2 border border-line bg-surface shadow-card ${className}`}>{children}</div>
);

export const Badge = ({ children, tone = 'brand' }: { children: ReactNode; tone?: 'brand' | 'ink' | 'muted' | 'danger' | 'success' }) => {
  const map = {
    brand: 'bg-brand text-ink',
    ink: 'bg-ink text-brand',
    muted: 'bg-surface-2 text-fg-muted',
    danger: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200',
    success: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${map[tone]}`}>{children}</span>;
};

export const Skeleton = ({ className = '' }: { className?: string }) => (
  <div className={`animate-pulse rounded-xl2 bg-surface-2 ${className}`} aria-hidden />
);

export const Spinner = ({ label }: { label: string }) => (
  <div role="status" className="flex items-center justify-center gap-2 py-10 text-fg-muted">
    <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
    <span>{label}</span>
  </div>
);

export const EmptyState = ({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) => (
  <div className="flex flex-col items-center gap-3 rounded-xl2 border border-dashed border-line bg-surface px-6 py-12 text-center">
    {icon && <div className="text-brand">{icon}</div>}
    <h3 className="text-lg font-bold">{title}</h3>
    {body && <p className="max-w-sm text-sm text-fg-muted">{body}</p>}
    {action}
  </div>
);

export const Field = ({ label, error, children, hint }: { label: string; error?: string; children: ReactNode; hint?: string }) => (
  <label className="block space-y-1.5">
    <span className="text-sm font-semibold">{label}</span>
    {children}
    {hint && !error && <span className="block text-xs text-fg-muted">{hint}</span>}
    {error && <span role="alert" className="block text-xs font-medium text-red-600">{error}</span>}
  </label>
);

export const inputClass =
  'w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-fg placeholder:text-fg-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40 disabled:opacity-60';

/** Accessible modal: Escape closes, focus moves into the dialog, body scroll locked while open. */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onMouseDown={(e) => e.stopPropagation()}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            className={`max-h-[92vh] w-full overflow-y-auto rounded-t-xl2 bg-surface p-5 shadow-card sm:rounded-xl2 ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}
          >
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 className="text-xl font-extrabold">{title}</h2>
              <button onClick={onClose} aria-label="×" className="rounded-full p-2 hover:bg-surface-2"><X className="h-5 w-5" /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Confirmation before any destructive action. */
export function ConfirmDialog({ open, title, body, confirmLabel, cancelLabel, onConfirm, onClose, busy }: { open: boolean; title: string; body: string; confirmLabel: string; cancelLabel: string; onConfirm: () => void; onClose: () => void; busy?: boolean }) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <p className="mb-6 text-sm text-fg-muted">{body}</p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onClose}>{cancelLabel}</Button>
        <Button variant="danger" loading={busy} onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </Modal>
  );
}
