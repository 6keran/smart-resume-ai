'use client';

import React from 'react';
import { LucideIcon, FileText, AlertCircle, RefreshCw } from 'lucide-react';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  actionText?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  icon: Icon = FileText,
  title,
  description,
  actionText,
  onAction,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center p-8 rounded-card border border-dashed border-[var(--color-border-hairline)] bg-[var(--bg-card)] ${className}`}
    >
      <div className="w-10 h-10 rounded-control bg-[var(--accent-subtle)] text-[var(--accent)] flex items-center justify-center mb-4">
        <Icon className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
      </div>
      <h3 className="text-base font-medium text-[var(--text-primary)] mb-1">{title}</h3>
      <p className="text-sm text-[var(--text-secondary)] max-w-md mb-6">{description}</p>
      {actionText && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex items-center gap-2 min-h-10 px-4 rounded-control bg-[var(--accent)] text-white font-medium text-sm hover:bg-[var(--accent-hover)] transition-colors"
        >
          {actionText}
        </button>
      )}
    </div>
  );
}

export function LoadingState({
  title = 'Loading workspace',
  message = 'Preparing your document and scoring breakdown.',
  className = '',
}: {
  title?: string;
  message?: string;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center p-10 rounded-card border border-[var(--color-border-hairline)] bg-[var(--bg-card)] ${className}`}
    >
      <div className="mb-4 flex items-center justify-center">
        <div className="w-10 h-10 rounded-full border-2 border-[var(--accent)]/20 border-t-[var(--accent)] animate-spin" />
      </div>
      <h4 className="text-base font-medium text-[var(--text-primary)] mb-1">{title}</h4>
      <p className="text-sm text-[var(--text-secondary)] max-w-sm">{message}</p>
    </div>
  );
}

export function ErrorState({
  title = 'Service temporarily unavailable',
  message = 'We encountered an unexpected condition while communicating with the service. Please try again shortly.',
  onRetry,
  className = '',
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center p-8 rounded-card border border-[var(--color-danger)]/25 bg-[var(--color-danger-tint)] ${className}`}
    >
      <div className="w-10 h-10 rounded-control bg-[var(--color-danger)]/10 text-[var(--color-danger)] flex items-center justify-center mb-4">
        <AlertCircle className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
      </div>
      <h4 className="text-base font-medium text-[var(--text-primary)] mb-1">{title}</h4>
      <p className="text-sm text-[var(--text-secondary)] max-w-md mb-5">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 min-h-10 px-4 rounded-control border border-[var(--color-border)] bg-[var(--bg-card)] hover:bg-[var(--bg-secondary)] text-[var(--text-primary)] text-small font-medium transition-colors"
        >
          <RefreshCw className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
          Try again
        </button>
      )}
    </div>
  );
}
