'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  variant?: 'default' | 'elevated' | 'interactive' | 'accent' | 'glass' | 'glass-elevated' | 'liquid' | 'workbench' | 'hero' | 'bento';
  glow?: boolean;
}

export function GlassCard({
  children,
  className,
  variant = 'default',
  glow: _glow = false,
  ...props
}: GlassCardProps) {
  const variantStyles = {
    default: 'glass-card',
    elevated: 'glass-card bg-[var(--bg-card)]',
    interactive: 'glass-card-interactive',
    liquid: 'glass-card-interactive',
    workbench: 'glass-card',
    hero: 'glass-hero',
    accent: 'glass-card border-[var(--color-accent)]/30',
    glass: 'glass-card',
    'glass-elevated': 'glass-card bg-[var(--bg-card)]',
    bento: 'bento-card',
  };

  return (
    <div
      data-reference-panel="true"
      className={cn(
        'relative rounded-card p-5 sm:p-6',
        variantStyles[variant],
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
