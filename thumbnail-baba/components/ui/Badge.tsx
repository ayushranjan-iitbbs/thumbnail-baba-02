import { ReactNode } from 'react';
import { clsx } from 'clsx';

interface BadgeProps {
  children: ReactNode;
  variant?: 'free' | 'pro' | 'premium' | 'new' | 'trending' | 'default';
  className?: string;
}

export default function Badge({ children, variant = 'default', className }: BadgeProps) {
  return (
    <span className={clsx(
      'inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full',
      {
        'bg-white/10 text-white/70': variant === 'default',
        'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30': variant === 'free',
        'bg-blue-500/20 text-blue-400 border border-blue-500/30': variant === 'pro',
        'bg-purple-500/20 text-purple-400 border border-purple-500/30': variant === 'premium',
        'bg-green-500/20 text-green-400 border border-green-500/30': variant === 'new',
        'bg-orange-500/20 text-orange-400 border border-orange-500/30': variant === 'trending',
      },
      className
    )}>
      {children}
    </span>
  );
}
