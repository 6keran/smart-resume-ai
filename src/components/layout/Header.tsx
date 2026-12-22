'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Menu,
  X,
  FileText,
  BadgeCheck,
  FileEdit,
  BriefcaseBusiness,
  MessageSquare,
  Wand2,
  Target,
  Home,
  LogOut,
  BarChart3,
  HelpCircle,
  Code2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUserProfile } from '@/components/user/UserContext';
import { AnimatedDrawer } from '@/components/ui/MotionPrimitives';
import { BrandMark } from '@/components/ui/BrandMark';

export function Header() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, logout } = useUserProfile();

  // If in full assessment screen, admin console, user dashboard, auth pages, or public landing page, hide standard header
  if (
    pathname?.startsWith('/skills/assess/') ||
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/dashboard') ||
    pathname?.startsWith('/workspace') ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password' ||
    (pathname === '/' && !user)
  ) {
    return null;
  }

  const getPageTitle = () => {
    switch (pathname) {
      case '/':
        return 'Home';
      case '/ats-score':
        return 'ATS Resume Score';
      case '/analyzer':
        return 'Resume Analyzer';
      case '/improver':
        return 'Resume Improver';
      case '/builder':
        return 'Resume Builder';
      case '/projects':
        return 'Project Mentor';
      case '/skills':
        return 'Skill Assessments';
      case '/job-match':
        return 'Job Match';
      case '/jobs':
        return 'Job Search';
      case '/guidance':
        return 'Career Guidance';
      case '/feedback':
        return 'Feedback';
      case '/faq':
        return 'Frequently Asked Questions';
      default:
        if (pathname?.startsWith('/skills/certificate/')) return 'Skill Certificate';
        return 'Smart Resume AI';
    }
  };

  const navLinks: { label: string; href: string; icon: React.ElementType }[] = [
    { label: 'Home', href: '/', icon: Home },
    { label: 'ATS Score', href: '/ats-score', icon: BarChart3 },
    { label: 'Resume Analyzer', href: '/analyzer', icon: FileText },
    { label: 'Project Mentor', href: '/projects', icon: Code2 },
    { label: 'Skill Assessments', href: '/skills', icon: BadgeCheck },
    { label: 'Resume Builder', href: '/builder', icon: FileEdit },
    { label: 'Job Search', href: '/jobs', icon: BriefcaseBusiness },
    { label: 'FAQ', href: '/faq', icon: HelpCircle },
    { label: 'Feedback', href: '/feedback', icon: MessageSquare },
  ];

  return (
    <>
      <header
        data-no-print="true"
        className="app-topbar sticky top-0 z-20 w-full h-14 bg-[var(--color-bg-subtle-2)] border-b border-[var(--color-border-hairline)] flex items-center justify-between px-4 sm:px-6 no-print transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0 shrink">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="md:hidden inline-flex items-center justify-center min-w-11 min-h-11 rounded-control border border-[var(--color-border-hairline)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-subtle)] transition-colors shrink-0"
            aria-label="Open mobile navigation menu"
          >
            <Menu className="w-[18px] h-[18px]" strokeWidth={1.5} aria-hidden="true" />
          </button>

          <div className="flex items-center min-w-0">
            <span className="font-medium text-body-lg text-[var(--color-text)] truncate max-w-[160px] sm:max-w-none">
              {getPageTitle()}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {user?.name ? (
            <div className="flex items-center gap-2">
              <Link
                href="/dashboard"
                title={`Dashboard (${user.name})`}
                aria-label={`Dashboard (${user.name})`}
                className="inline-flex items-center gap-2 min-h-9 px-3 rounded-control bg-[var(--color-bg-subtle)] border border-[var(--color-border-hairline)] hover:border-[var(--color-border)] text-small text-[var(--color-text)] transition-colors shrink-0"
              >
                <span className="w-5 h-5 rounded-full bg-[var(--color-accent-tint)] text-[var(--color-accent)] font-medium text-caption flex items-center justify-center shrink-0">
                  {user.name.charAt(0).toUpperCase()}
                </span>
                <span className="font-medium text-small max-w-[110px] lg:max-w-[140px] truncate text-[var(--color-text)] hidden sm:inline">
                  {user.name}
                </span>
                <span className="text-caption font-medium text-[var(--color-accent)] hidden lg:inline">
                  Dashboard
                </span>
              </Link>
              <button
                type="button"
                onClick={() => logout()}
                className="inline-flex items-center justify-center min-w-9 min-h-9 rounded-control border border-[var(--color-border-hairline)] bg-[var(--color-bg-subtle-2)] text-[var(--color-text-secondary)] hover:text-[var(--color-danger)] hover:border-[var(--color-danger)]/40 transition-colors cursor-pointer"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <LogOut className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="inline-flex items-center justify-center min-h-9 px-3.5 rounded-control text-small font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-subtle)] transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center justify-center min-h-9 px-4 rounded-control bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-small font-medium text-[var(--color-on-accent)] transition-colors hidden sm:inline-flex"
              >
                Get Started
              </Link>
            </div>
          )}
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      <AnimatedDrawer
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        containerClassName="lg:hidden"
        className="app-navigation-drawer w-72 max-w-[85vw] p-4 flex flex-col justify-between bg-[var(--color-bg-subtle-2)]"
      >
        <div>
          <div className="flex items-center justify-between pb-4 border-b border-[var(--color-border-hairline)]">
            <Link
              href="/"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2.5 min-w-0"
            >
              <BrandMark size={28} />
              <div className="flex flex-col leading-tight">
                <span className="font-semibold text-body-lg tracking-tight text-[var(--color-text)]">
                  Smart Resume
                </span>
                <span className="text-caption text-[var(--color-text-secondary)]">
                  Career workspace
                </span>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="inline-flex items-center justify-center min-w-11 min-h-11 rounded-control text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer"
              aria-label="Close navigation drawer"
            >
              <X className="w-[18px] h-[18px]" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>

          <nav className="mt-4 space-y-1" aria-label="Primary drawer navigation">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    'w-full min-h-11 flex items-center gap-2.5 px-3 rounded-control text-body font-medium transition-colors',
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
                  <span className="truncate flex-1 text-left">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-6 pt-4 border-t border-[var(--color-border-hairline)]">
            <p className="px-3 text-caption font-medium text-[var(--color-text-tertiary)] mb-2">
              AI tools
            </p>
            <div className="space-y-1">
              <Link
                href="/improver"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full min-h-11 flex items-center gap-2.5 px-3 rounded-control text-body font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-subtle)] transition-colors"
              >
                <span className="w-5 h-5 flex items-center justify-center shrink-0">
                  <Wand2 className="w-[18px] h-[18px] text-[var(--color-text-tertiary)]" strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span className="truncate flex-1 text-left">Resume Improver</span>
              </Link>
              <Link
                href="/job-match"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full min-h-11 flex items-center gap-2.5 px-3 rounded-control text-body font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-subtle)] transition-colors"
              >
                <span className="w-5 h-5 flex items-center justify-center shrink-0">
                  <Target className="w-[18px] h-[18px] text-[var(--color-text-tertiary)]" strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span className="truncate flex-1 text-left">Job Match Engine</span>
              </Link>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-[var(--color-border-hairline)] space-y-2">
          {user?.name ? (
            <div className="space-y-2">
              <Link
                href="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full min-h-11 flex items-center justify-center gap-2 px-3 rounded-control bg-[var(--color-bg-subtle)] border border-[var(--color-border-hairline)] text-[var(--color-text)] text-small font-medium hover:border-[var(--color-border)] transition-colors"
              >
                <span>Dashboard ({user.name})</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  logout();
                }}
                className="w-full min-h-11 flex items-center justify-center gap-2 px-3 rounded-control border border-[var(--color-danger)]/30 text-[var(--color-danger)] text-small font-medium hover:bg-[var(--color-danger-tint)] transition-colors cursor-pointer"
              >
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-11 flex items-center justify-center px-3 rounded-control border border-[var(--color-border)] text-small font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-subtle)] transition-colors text-center"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-11 flex items-center justify-center px-3 rounded-control bg-[var(--color-accent)] text-[var(--color-on-accent)] text-small font-medium hover:bg-[var(--color-accent-hover)] transition-colors text-center"
              >
                Register
              </Link>
            </div>
          )}
          <Link
            href="/analyzer"
            onClick={() => setMobileMenuOpen(false)}
            className="w-full min-h-11 flex items-center justify-center gap-2 px-3 rounded-control bg-[var(--color-accent)] text-[var(--color-on-accent)] text-small font-medium hover:bg-[var(--color-accent-hover)] transition-colors"
          >
            <FileText className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Analyze My Resume</span>
          </Link>
        </div>
      </AnimatedDrawer>
    </>
  );
}
