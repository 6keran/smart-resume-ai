const BASE = 'https://smart-resume.invalid';

export function getUserAuthDestination(from: string | null): string {
  if (!from?.startsWith('/') || from.startsWith('//') || from.includes('\\') || /[\r\n\t]/.test(from)) {
    return '/dashboard';
  }
  const destination = new URL(from, BASE);
  const pathname = destination.pathname.replace(/\/+$/, '') || '/';
  if (destination.origin !== BASE || destination.pathname.startsWith('//') ||
      pathname === '/login' || pathname === '/register' || pathname === '/admin' || pathname.startsWith('/admin/')) {
    return '/dashboard';
  }
  return destination.pathname + destination.search + destination.hash;
}
