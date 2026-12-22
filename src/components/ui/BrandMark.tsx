import React from 'react';
import Image from 'next/image';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

/** Renders the existing Smart Resume AI feather mark from /public/icon.svg. */
export function BrandMark({ size = 28, className = '' }: BrandMarkProps) {
  return (
    <Image
      src="/icon.svg"
      alt=""
      width={size}
      height={size}
      priority
      aria-hidden="true"
      className={`shrink-0 select-none ${className}`}
    />
  );
}
