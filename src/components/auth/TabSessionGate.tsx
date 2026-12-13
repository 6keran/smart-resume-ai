'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

declare global {
  interface Window {
    __sraTabSession?: {
      getTabId: () => string;
      rotateTabId: () => string;
      clearTabId: () => void;
    };
    __sraFetchPatched?: boolean;
  }
}

function getCurrentTabId(): string | null {
  try {
    if (typeof window === 'undefined') return null;
    if (window.__sraTabSession?.getTabId) {
      return window.__sraTabSession.getTabId();
    }
    return window.sessionStorage.getItem('sra_tab_id');
  } catch {
    return null;
  }
}

export function TabSessionGate({ mode }: { mode: 'user' | 'admin' }) {
  const router = useRouter();

  useEffect(() => {
    const controller = new AbortController();
    const currentPath = `${window.location.pathname}${window.location.search}`;
    const loginBase = mode === 'admin' ? '/admin/login' : '/login';
    const loginUrl = `${loginBase}?from=${encodeURIComponent(currentPath)}`;
    const signIn = () => {
      if (controller.signal.aborted) return;
      controller.abort();
      window.location.replace(loginUrl);
    };
    // The gate must also finish if the RSC refresh stalls after a successful check.
    const deadline = window.setTimeout(signIn, 10_000);

    async function verifyTab() {
      const tabId = getCurrentTabId();
      if (!tabId) {
        signIn();
        return;
      }

      try {
        const endpoint = mode === 'admin' ? '/api/admin/auth/me' : '/api/auth/session-check';
        const res = await fetch(endpoint, {
          method: 'GET',
          headers: { 'X-Tab-Id': tabId },
          cache: 'no-store',
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;

        if (!res.ok) {
          signIn();
          return;
        }

        // This tab holds a valid matching HttpOnly tab cookie -> re-fetch RSC tree with X-Tab-Id
        router.refresh();
      } catch {
        signIn();
      }
    }

    verifyTab();
    return () => {
      window.clearTimeout(deadline);
      controller.abort();
    };
  }, [mode, router]);

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[var(--color-bg)] text-[var(--text-secondary)]">
      <div className="flex flex-col items-center gap-3 text-center px-4">
        <div className="w-7 h-7 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
        <p className="text-xs font-medium tracking-wide">Verifying tab session…</p>
      </div>
    </div>
  );
}
