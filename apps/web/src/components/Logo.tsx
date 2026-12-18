'use client';
import Image from 'next/image';
import { motion } from 'framer-motion';

/**
 * Brand mark from the supplied logo (yellow badge, black/white wordmark).
 * `intro` plays a soft entrance (used on hero and sign-in screens); `hover` adds a gentle lift.
 * Both respect prefers-reduced-motion through MotionConfig in the providers.
 */
export function Logo({ size = 44, intro = false, hover = false }: { size?: number; intro?: boolean; hover?: boolean }) {
  return (
    <motion.span
      initial={intro ? { opacity: 0, scale: 0.7, rotate: -8 } : false}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      whileHover={hover ? { scale: 1.06, rotate: -3 } : undefined}
      transition={{ type: 'spring', stiffness: 260, damping: 18 }}
      className="inline-block"
      style={{ width: size, height: size }}
    >
      <Image src="/brand/logo.png" alt="Shawarma Family" width={size} height={size} priority className="rounded-full object-cover" style={{ width: size, height: size }} />
    </motion.span>
  );
}
