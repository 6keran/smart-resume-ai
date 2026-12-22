'use client';

import React, { useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { Loader2 } from 'lucide-react';
import { googleClientId, googleOAuthConfigured } from '@/lib/firebaseConfig';

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdApi {
  initialize(config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    ux_mode?: 'popup' | 'redirect';
  }): void;
  renderButton(
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      width?: number;
      logo_alignment?: 'left' | 'center';
    },
  ): void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleIdApi;
      };
    };
  }
}

interface GoogleSignInButtonProps {
  disabled?: boolean;
  busy?: boolean;
  onCredential: (credential: string) => Promise<void> | void;
  onError: (message: string) => void;
}

export function GoogleSignInButton({
  disabled = false,
  busy = false,
  onCredential,
  onError,
}: GoogleSignInButtonProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onCredentialRef = useRef(onCredential);
  const onErrorRef = useRef(onError);
  const [scriptReady, setScriptReady] = useState(false);
  const [scriptFailed, setScriptFailed] = useState(false);

  useEffect(() => {
    onCredentialRef.current = onCredential;
    onErrorRef.current = onError;
  }, [onCredential, onError]);

  useEffect(() => {
    if (window.google?.accounts?.id) {
      setScriptReady(true);
    }
  }, []);

  useEffect(() => {
    if (!googleOAuthConfigured || !scriptReady || !containerRef.current) return;
    const gsi = window.google?.accounts?.id;
    if (!gsi) return;

    const container = containerRef.current;
    container.innerHTML = '';

    gsi.initialize({
      client_id: googleClientId,
      ux_mode: 'popup',
      callback: (response: GoogleCredentialResponse) => {
        const credential = response?.credential?.trim();
        if (!credential) {
          onErrorRef.current('Google sign-in did not return an ID token. Please try again.');
          return;
        }
        void onCredentialRef.current(credential);
      },
    });

    const width = Math.min(380, Math.max(240, container.clientWidth || 360));
    gsi.renderButton(container, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      width,
      logo_alignment: 'center',
    });

    return () => {
      container.innerHTML = '';
    };
  }, [scriptReady]);

  if (!googleOAuthConfigured || scriptFailed) {
    return (
      <button
        type="button"
        disabled={disabled || busy}
        onClick={() => {
          onError(
            !googleOAuthConfigured
              ? 'Google sign-in is not configured yet (NEXT_PUBLIC_GOOGLE_CLIENT_ID is missing).'
              : 'Google Sign-In could not load. Please check your connection and try again.',
          );
        }}
        className="btn-secondary flex h-11 w-full items-center justify-center gap-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? (
          <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
        ) : (
          <svg aria-hidden="true" viewBox="0 0 48 48" className="h-[18px] w-[18px]">
            <path fill="#4285F4" d="M43.61 24.46c0-1.4-.12-2.74-.36-4.03H24v7.63h11a9.4 9.4 0 0 1-4.08 6.17v5.13h6.61c3.87-3.56 6.08-8.8 6.08-14.9Z" />
            <path fill="#34A853" d="M24 44c5.51 0 10.13-1.83 13.5-4.64l-6.61-5.13c-1.83 1.23-4.16 1.97-6.89 1.97-5.33 0-9.85-3.6-11.47-8.44H5.71v5.3A20 20 0 0 0 24 44Z" />
            <path fill="#FBBC05" d="M12.53 27.76A12 12 0 0 1 11.9 24c0-1.3.22-2.56.62-3.76v-5.3H5.71a20 20 0 0 0 0 18.12l6.82-5.3Z" />
            <path fill="#EA4335" d="M24 11.8c3.01 0 5.7 1.03 7.83 3.06l5.85-5.85C34.13 5.71 29.51 4 24 4A20 20 0 0 0 5.71 14.94l6.82 5.3C14.15 15.4 18.67 11.8 24 11.8Z" />
          </svg>
        )}
        Continue with Google
      </button>
    );
  }

  return (
    <div className="relative flex min-h-11 w-full items-center justify-center">
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onReady={() => setScriptReady(true)}
        onError={() => setScriptFailed(true)}
      />
      <div
        ref={containerRef}
        className={`flex w-full justify-center ${disabled || busy ? 'pointer-events-none opacity-50' : ''}`}
      />
      {busy && (
        <div className="absolute inset-0 flex items-center justify-center gap-2 rounded-lg bg-[var(--bg-card)]/80 text-xs font-medium text-[var(--text-primary)]">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span>Signing in with Google…</span>
        </div>
      )}
    </div>
  );
}
