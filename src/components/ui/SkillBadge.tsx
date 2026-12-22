'use client';

import React from 'react';
import { SkillStatus, SupportedSkill } from '@/types/skills';
import { CheckCircle2, Clock, HelpCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export function SkillBadge({
  skill,
  status,
  score,
  onClick,
  className = '',
}: {
  skill: SupportedSkill | string;
  status: SkillStatus;
  score?: number;
  onClick?: () => void;
  className?: string;
}) {
  const config = {
    verified: {
      label: 'Verified',
      icon: CheckCircle2,
      badgeClass:
        'bg-[var(--color-success-tint)] text-[var(--color-success)] border-[var(--color-success)]/30 hover:border-[var(--color-success)]/50',
      iconClass: 'text-[var(--color-success)]',
    },
    claimed: {
      label: 'Claimed',
      icon: Clock,
      badgeClass:
        'bg-[var(--color-warning-tint)] text-[var(--color-warning)] border-[var(--color-warning)]/30 hover:border-[var(--color-warning)]/50',
      iconClass: 'text-[var(--color-warning)]',
    },
    'not-verified': {
      label: 'Not verified',
      icon: HelpCircle,
      badgeClass:
        'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] border-[var(--color-border-hairline)] hover:border-[var(--color-border)]',
      iconClass: 'text-[var(--color-text-tertiary)]',
    },
  }[status];

  const Icon = config.icon;

  return (
    <div
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-2 px-3 py-1.5 rounded-control border text-caption font-medium transition-colors duration-150 select-none',
        config.badgeClass,
        onClick && 'cursor-pointer',
        className
      )}
    >
      <Icon className={cn('w-4 h-4 shrink-0', config.iconClass)} strokeWidth={1.5} aria-hidden="true" />
      <span className="font-medium text-[var(--color-text)]">{skill}</span>
      <span className="opacity-60">·</span>
      <span className="text-caption">{config.label}</span>
      {score !== undefined && status === 'verified' && (
        <span className="ml-1 font-mono tabular-nums text-caption font-medium">
          {score}/10
        </span>
      )}
    </div>
  );
}
