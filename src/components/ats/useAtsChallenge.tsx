'use client';

import Script from 'next/script';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useUserProfile } from '@/components/user/UserContext';

interface Turnstile {
  render(container: HTMLElement, options: { sitekey: string; action: string }): string;
  getResponse(id: string): string;
  reset(id: string): void;
  remove(id: string): void;
}

declare global { interface Window { turnstile?: Turnstile } }

export function useAtsChallenge() {
  const { user, loading } = useUserProfile();
  return useTurnstileChallenge('ats_scan', !loading && !user);
}

export function useTurnstileChallenge(action: 'ats_scan' | 'auth_login' | 'auth_register', enabled = true) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const widget = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  const required = enabled && Boolean(siteKey);
  useEffect(() => {
    if (!required || !ready || !siteKey || !container || !window.turnstile) return;
    const api = window.turnstile;
    const id = api.render(container, { sitekey: siteKey, action });
    widget.current = id;
    return () => { api.remove(id); widget.current = null; };
  }, [action, container, ready, required, siteKey]);

  const takeToken = useCallback(() => {
    if (!required) return '';
    const id = widget.current;
    const token = id === null ? '' : window.turnstile?.getResponse(id);
    if (id === null || !token) throw new Error(action === 'ats_scan' ? 'Complete the verification before starting your free scan.' : 'Complete the verification to continue.');
    window.turnstile?.reset(id);
    return token;
  }, [action, required]);

  return { takeToken, element: required ? <>
    <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={() => setReady(true)} onError={() => setFailed(true)} />
    <div ref={setContainer} />
    {failed && <p role="alert">Verification could not load. Reload this page and try again.</p>}
  </> : null };
}
