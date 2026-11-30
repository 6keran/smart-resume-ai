'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

const USER_LOCAL_STORAGE_KEYS = [
  'sra_resume_data',
  'sra_builder_step',
  'sra_target_job',
  'sra_improvements',
  'sra_analysis_result',
  'sra_matches',
];

export function clearClientSessionArtifacts() {
  try {
    window.__sraTabSession?.rotateTabId?.();
  } catch {}
  try {
    for (const key of USER_LOCAL_STORAGE_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch {}
}

export function SessionGuardListener({
  mode,
  enabled = true,
}: {
  mode: 'user' | 'admin';
  enabled?: boolean;
}) {
  const pathname = usePathname();

  useEffect(() => {
    if (!enabled) return;

    let checking = false;

    const validateActiveTabSession = async () => {
      if (checking) return;
      checking = true;
      try {
        const tabId =
          window.__sraTabSession?.getTabId?.() ||
          window.sessionStorage.getItem('sra_tab_id');
        const loginBase = mode === 'admin' ? '/admin/login' : '/login';
        const fromTarget = `${window.location.pathname}${window.location.search}`;
        const loginUrl = `${loginBase}?from=${encodeURIComponent(fromTarget)}`;

        if (!tabId) {
          if (mode === 'user') clearClientSessionArtifacts();
          window.location.replace(loginUrl);
          return;
        }

        const endpoint = mode === 'admin' ? '/api/admin/auth/me' : '/api/auth/session-check';
        const res = await fetch(endpoint, {
          method: 'GET',
          headers: { 'X-Tab-Id': tabId },
          cache: 'no-store',
        });

        if (res.status === 401) {
          if (mode === 'user') clearClientSessionArtifacts();
          window.location.replace(loginUrl);
        }
      } catch {
        // Ignore transient network errors
      } finally {
        checking = false;
      }
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        validateActiveTabSession();
      }
    };

    const handlePopState = () => {
      validateActiveTabSession();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        validateActiveTabSession();
      }
    };

    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('popstate', handlePopState);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('popstate', handlePopState);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [mode, enabled, pathname]);

  return null;
}
