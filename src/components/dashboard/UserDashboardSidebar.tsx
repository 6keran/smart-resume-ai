'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronLeft, ChevronRight, LogOut, Sparkles } from 'lucide-react';
import { dashboardMenuGroups } from './dashboardMenu';
import { cn } from '@/lib/utils';
import { useUserProfile } from '@/components/user/UserContext';

interface UserDashboardSidebarProps {
  user: {
    id: string;
    name: string;
    email: string | null;
  };
}

export function UserDashboardSidebar({ user }: UserDashboardSidebarProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const { logout } = useUserProfile();


  if (pathname.startsWith('/dashboard/tools/skills/assess/')) return null;

  return (
    <aside
      data-no-print="true"
      className={cn(
        'app-sidebar hidden md:flex flex-col border border-[var(--border-color)] transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] relative z-30 shrink-0 h-[calc(100vh-1.5rem)] sticky top-3 my-3 ml-3 rounded-[26px] no-print select-none overflow-hidden',
        collapsed ? 'w-20' : 'w-64'
      )}
    >
      {/* Brand Header */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-[var(--border-color)] shrink-0">
        <Link href="/dashboard" className="flex items-center gap-3 overflow-hidden min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[var(--accent)] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
            <Sparkles className="w-4 h-4" />
          </div>
          {!collapsed && (
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-sm tracking-tight text-[var(--text-primary)] leading-tight whitespace-nowrap">
                Smart Resume
              </span>
              <span className="text-[10px] text-[var(--accent)] font-mono font-semibold tracking-wider uppercase whitespace-nowrap">
                Career AI
              </span>
            </div>
          )}
        </Link>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto py-4 px-3 space-y-6">
        {dashboardMenuGroups.map((group, index) => (
          <div key={group.label ?? group.items[0].href} className={cn('space-y-1', index > 0 && 'pt-3 border-t border-[var(--border-color)]')}>
            {!collapsed && group.label && (
              <p className="px-3 text-[10px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider mb-2 select-none">
                {group.label}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === '/dashboard'
                  ? pathname === '/dashboard'
                  : pathname === item.href || (item.href !== '/dashboard' && pathname?.startsWith(item.href));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    'w-full h-9 flex items-center rounded-full text-xs font-medium transition-colors duration-150 relative select-none',
                    collapsed ? 'justify-center px-0' : 'justify-start gap-2.5 px-3.5',
                    isActive
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold border border-[var(--border-color)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)]'
                  )}
                >
                  <Icon
                    className={cn(
                      'w-4 h-4 shrink-0 transition-transform duration-150',
                      isActive ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
                    )}
                  />
                  {!collapsed && (
                    <span className="truncate flex-1 text-left leading-normal">
                      {item.label}
                    </span>
                  )}
                  {!collapsed && item.badge && (
                    <span className="text-[9px] font-bold tracking-wider uppercase px-1.5 py-0.5 rounded bg-[var(--accent-subtle)] text-[var(--accent)] border border-[var(--accent)]/30 mr-1">
                      {item.badge}
                    </span>
                  )}
                  {!collapsed && isActive && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0" />
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </div>

      {/* Profile Card */}
      <div className="p-3 border-t border-[var(--border-color)] bg-transparent space-y-2">
        <div className="flex items-center gap-2.5 p-2 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-color)] shadow-xs">
          <div className="w-7 h-7 rounded-full bg-[var(--accent)] text-white font-bold text-xs flex items-center justify-center shrink-0">
            {user.name.charAt(0).toUpperCase()}
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                {user.name}
              </p>
              <p className="text-[10px] text-[var(--text-muted)] truncate">
                {user.email || 'Candidate'}
              </p>
            </div>
          )}
          {!collapsed && (
            <button
              onClick={() => logout()}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-1 rounded-full text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-400/10 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Collapse Toggle */}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="w-full flex items-center justify-center py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-full hover:bg-[var(--bg-card)] transition-colors cursor-pointer"
          title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          aria-label={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>
    </aside>
  );
}
