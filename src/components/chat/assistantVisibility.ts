import { standaloneToolPath } from '@/lib/dashboardRoutes';

// Keep eligibility identical for the loader and the persistent conversation component.
export function isAssistantExcludedRoute(currentPath: string | null) {
  const pathname = standaloneToolPath(currentPath ?? '');
  return Boolean(pathname?.startsWith('/login') || pathname?.startsWith('/register') ||
    pathname?.startsWith('/forgot-password') || pathname?.startsWith('/reset-password') ||
    pathname?.startsWith('/admin') || pathname?.startsWith('/skills/assess') ||
    pathname?.startsWith('/skills/certificate') || pathname?.startsWith('/assessment') ||
    pathname?.startsWith('/assessments') || pathname === '/privacy' || pathname === '/terms' || pathname === '/workspace');
}
