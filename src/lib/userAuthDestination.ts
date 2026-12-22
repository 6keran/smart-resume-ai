const BASE = 'https://smart-resume.invalid';

function localDestination(from: string | null) {
  if (!from?.startsWith('/') || from.startsWith('//') || from.includes('\\') ||
      Array.from(from).some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) return null;
  const url = new URL(from, BASE);
  if (url.origin !== BASE || url.pathname.startsWith('//')) return null;
  return { path: url.pathname.replace(/\/+$/, '') || '/', href: url.pathname + url.search + url.hash };
}

export function getUserAuthDestination(from: string | null): string {
  const to = localDestination(from);
  if (!to || ['/login', '/register', '/forgot-password', '/reset-password', '/admin'].includes(to.path) || to.path.startsWith('/admin/')) return '/dashboard';
  return to.href;
}

export function getSafeAdminDestination(from: string | null): string {
  const to = localDestination(from);
  return to?.path.startsWith('/admin/') && to.path !== '/admin/login' ? to.href : '/admin/dashboard';
}
