'use client';

import React from 'react';

interface SkeletonProps {
  className?: string;
  style?: React.CSSProperties;
}

export function Skeleton({ className = '', style }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`skeleton-shimmer rounded-control ${className}`}
      style={style}
    />
  );
}

export function SkeletonCard({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`p-5 rounded-card border border-[var(--color-border-hairline)] bg-[var(--color-bg-subtle-2)] space-y-3.5 ${className}`}
    >
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-4 w-14 rounded-full" />
      </div>
      <Skeleton className="h-3.5 w-3/4" />
      <div className="pt-2 flex items-center gap-2">
        <Skeleton className="h-6 w-20 rounded-control" />
        <Skeleton className="h-6 w-16 rounded-control" />
      </div>
    </div>
  );
}

export function SkeletonBoard({ columns = 5 }: { columns?: number }) {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-1 md:grid-cols-5 gap-4 items-start"
    >
      {Array.from({ length: columns }).map((_, colIdx) => (
        <div
          key={colIdx}
          className="rounded-card bg-[var(--color-bg-subtle)] border border-[var(--color-border-hairline)] p-3.5 flex flex-col space-y-3 min-h-[380px]"
        >
          <div className="flex items-center justify-between pb-2.5 border-b border-[var(--color-border-hairline)]">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-6 rounded-full" />
          </div>
          <div className="space-y-2.5 flex-1">
            <div className="p-3.5 rounded-control bg-[var(--color-bg-subtle-2)] border border-[var(--color-border-hairline)] space-y-2">
              <Skeleton className="h-3.5 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
              <div className="pt-2 border-t border-[var(--color-border-hairline)] flex justify-between">
                <Skeleton className="h-3 w-10" />
                <Skeleton className="h-3 w-14" />
              </div>
            </div>
            <div className="p-3.5 rounded-control bg-[var(--color-bg-subtle-2)] border border-[var(--color-border-hairline)] space-y-2">
              <Skeleton className="h-3.5 w-2/3" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
