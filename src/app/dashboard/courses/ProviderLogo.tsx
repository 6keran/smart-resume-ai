'use client';

import { useState } from 'react';
import { getProviderLogoSpec } from '@/lib/learning/providerLogos';

export interface ProviderLogoProps {
  provider: string;
  size?: 'sm' | 'md';
  /** Optional explicit override (primarily for verifying image-load fallback behavior). */
  srcOverride?: string | null;
  className?: string;
}

/**
 * Displays an authentic locally stored provider logo inside a contrast-safe frame
 * preserving the original aspect ratio (object-contain) with graceful initials fallback.
 */
export function ProviderLogo({ provider, size = 'md', srcOverride, className = '' }: ProviderLogoProps) {
  const spec = getProviderLogoSpec(provider);
  const src = srcOverride === undefined ? spec.src : srcOverride;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;

  const boxSize =
    size === 'sm'
      ? 'h-7 w-12 px-1.5 py-0.5 rounded-md'
      : 'h-11 w-20 px-2 py-1.5 rounded-lg';

  const surfaceClass =
    spec.surface === 'dark'
      ? 'bg-[#151c28] text-white border-white/15'
      : 'bg-white text-[#161822] border-black/10 dark:border-white/15';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border overflow-hidden select-none ${boxSize} ${
        showImage
          ? surfaceClass
          : 'bg-[var(--bg-secondary)] text-[var(--text-primary)] border-[var(--border-color)]'
      } ${className}`.trim()}
    >
      {showImage && src ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={src}
          alt={`${provider} official logo`}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(src)}
          className="max-h-full max-w-full w-auto h-auto object-contain object-center"
        />
      ) : (
        <span
          role="img"
          aria-label={`${provider} logo`}
          data-provider-fallback={spec.initials}
          className={size === 'sm' ? 'text-[11px] font-bold tracking-wider' : 'text-xs font-bold tracking-wider'}
        >
          {spec.initials}
        </span>
      )}
    </span>
  );
}
