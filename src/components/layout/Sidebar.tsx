'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  FileText,
  BadgeCheck,
  FileEdit,
  BriefcaseBusiness,
  MessageSquare,
  ChevronLeft,
  ChevronRight,
  Wand2,
  Target,
  BarChart3,
  Code2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUserProfile } from '@/components/user/UserContext';
import { BrandMark } from '@/components/ui/BrandMark';

export function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const { user } = useUserProfile();

  // If inside full assessment screen, admin console, user dashboard, auth pages, or unauthenticated public landing, hide sidebar
  if (
    pathname?.startsWith('/skills/assess/') ||
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/dashboard') ||
    pathname?.startsWith('/workspace') ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password' ||
    pathname === '/faq' ||
    (pathname === '/' && !user)
  ) {
    return null;
  }

  const primaryNavItems: { label: string; href: string; icon: React.ElementType }[] = [
    { label: 'Home', href: '/', icon: Home },
    { label: 'ATS Score', href: '/ats-score', icon: BarChart3 },
    { label: 'Resume Analyzer', href: '/analyzer', icon: FileText },
    { label: 'Project Mentor', href: '/projects', icon: Code2 },
    { label: 'Skill Assessments', href: '/skills', icon: BadgeCheck },
    { label: 'Resume Builder', href: '/builder', icon: FileEdit },
    { label: 'Job Search', href: '/jobs', icon: BriefcaseBusiness },
    { label: 'Feedback', href: '/feedback', icon: MessageSquare },
  ];

  const secondaryTools: { label: string; href: string; icon: React.ElementType }[] = [
    { label: 'Resume Improver', href: '/improver', icon: Wand2 },
    { label: 'Job Match', href: '/job-match', icon: Target },
  ];

  return (
    <aside
      data-no-print="true"
      className={cn(
        'app-sidebar hidden md:flex flex-col bg-[var(--color-bg-subtle-2)] border-r border-[var(--color-border-hairline)] transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] relative z-30 shrink-0 h-screen sticky top-0 no-print select-none',
        collapsed ? 'w-[72px]' : 'w-60'
      )}
    >
      {/* Brand Header */}
      <div className="h-14 flex items-center justify-between px-4 border-b border-[var(--color-border-hairline)] shrink-0">
        <Link href="/" className="flex items-center gap-2.5 overflow-hidden min-w-0">
          <BrandMark size={28} />
          {!collapsed && (
            <div className="flex flex-col leading-tight overflow-hidden">
              <span className="font-semibold tracking-tight text-body-lg text-[var(--color-text)] whitespace-nowrap">
                Smart Resume
              </span>
              <span className="text-caption text-[var(--color-text-secondary)] whitespace-nowrap">
                Career workspace
              </span>
            </div>
          )}
        </Link>
      </div>

      {/* Collapse Toggle Button */}
      <button
        type="button"
        onClick={() => setCollapsed(!collapsed)}
        className="absolute -right-3 top-16 w-6 h-6 rounded-full bg-[var(--color-bg-subtle-2)] border border-[var(--color-border-hairline)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:border-[var(--color-border)] flex items-center justify-center transition-colors z-40 cursor-pointer"
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {collapsed ? (
          <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
        ) : (
          <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
        )}
      </button>

      {/* Navigation List */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div className="w-full">
          {!collapsed && (
            <p className="px-3 text-caption font-medium text-[var(--color-text-tertiary)] mb-2 select-none">
              Platform
            </p>
          )}
          <nav className="w-full space-y-1" aria-label="Primary sidebar navigation">
            {primaryNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={collapsed ? item.label : undefined}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'w-full h-9 flex items-center rounded-control text-body font-medium transition-colors duration-150 select-none',
                    collapsed ? 'justify-center px-0' : 'justify-start gap-2.5 px-3',
                    isActive
                      ? 'bg-[var(--color-bg-subtle)] text-[var(--color-text)] border border-[var(--color-border-hairline)]'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-subtle)]'
                  )}
                >
                  <span className="w-5 h-5 flex items-center justify-center shrink-0">
                    <Icon
                      className={cn(
                        'w-[18px] h-[18px]',
                        isActive ? 'text-[var(--color-accent)]' : 'text-[var(--color-text-tertiary)]'
                      )}
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                  </span>
                  {!collapsed && (
                    <span className="truncate flex-1 text-left">{item.label}</span>
                  )}
                  {!collapsed && isActive && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-accent)] shrink-0" aria-hidden="true" />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="w-full">
          {!collapsed && (
            <p className="px-3 text-caption font-medium text-[var(--color-text-tertiary)] mb-2 select-none">
              AI tools
            </p>
          )}
          <nav className="w-full space-y-1" aria-label="AI tools sidebar navigation">
            {secondaryTools.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={collapsed ? item.label : undefined}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'w-full h-9 flex items-center rounded-control text-body font-medium transition-colors duration-150 select-none',
                    collapsed ? 'justify-center px-0' : 'justify-start gap-2.5 px-3',
                    isActive
                      ? 'bg-[var(--color-bg-subtle)] text-[var(--color-text)] border border-[var(--color-border-hairline)]'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-subtle)]'
                  )}
                >
                  <span className="w-5 h-5 flex items-center justify-center shrink-0">
                    <Icon
                      className={cn(
                        'w-[18px] h-[18px]',
                        isActive ? 'text-[var(--color-accent)]' : 'text-[var(--color-text-tertiary)]'
                      )}
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                  </span>
                  {!collapsed && (
                    <span className="truncate flex-1 text-left">{item.label}</span>
                  )}
                  {!collapsed && isActive && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-accent)] shrink-0" aria-hidden="true" />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Sidebar Footer */}
      <div className="p-3 border-t border-[var(--color-border-hairline)] shrink-0">
        {!collapsed && (
          <div className="w-full flex items-center justify-between px-2 py-1 text-caption text-[var(--color-text-tertiary)]">
            <span>Smart Resume AI</span>
            <span className="font-mono tabular-nums text-[var(--color-text-secondary)]">v2.0</span>
          </div>
        )}
      </div>
    </aside>
  );
}
