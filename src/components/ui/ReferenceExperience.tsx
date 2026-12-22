'use client';

import { type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { standaloneToolPath } from '@/lib/dashboardRoutes';

/** Route-type wrapper; avoids DOM mutation observers so initial paint stays instant. */
export function ReferenceExperience({ children }: { children: ReactNode }) {
  const pathname = standaloneToolPath(usePathname());
  const kind = pathname === '/' ? 'home'
    : pathname?.startsWith('/skills/certificate/') ? 'document'
    : pathname?.startsWith('/skills/assess/') ? 'assessment'
    : pathname === '/login' || pathname === '/register' || pathname === '/forgot-password' || pathname === '/reset-password' || pathname === '/admin/login' ? 'auth'
    : pathname?.startsWith('/admin') ? 'operations'
    : pathname?.startsWith('/dashboard') ? 'records' : 'workspace';

  return <div className={`reference-experience reference-experience--${kind}`}>{children}</div>;
}
