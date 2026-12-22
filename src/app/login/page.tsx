'use client';

import React, { useCallback, useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  FileText,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ArrowRight,
  Loader2,
  AlertCircle,
  FileSearch,
  Wand2,
  BadgeCheck,
  Briefcase,
  ShieldCheck,
  X,
  HelpCircle,
} from 'lucide-react';
import { useUserProfile } from '@/components/user/UserContext';
import { useTurnstileChallenge } from '@/components/ats/useAtsChallenge';
import { firebaseGoogleConfigured, firebaseWebConfigured, GOOGLE_REDIRECT_KEY } from '@/lib/firebaseConfig';
import { getUserAuthDestination } from '@/lib/userAuthDestination';

import { motion } from 'framer-motion';

const CAREER_JOURNEY = [
  {
    step: '01',
    title: 'ANALYZE',
    desc: 'Review structure and keywords',
    icon: FileSearch,
  },
  {
    step: '02',
    title: 'IMPROVE',
    desc: 'Refine resume bullet wording',
    icon: Wand2,
  },
  {
    step: '03',
    title: 'VERIFY',
    desc: 'Take a technical assessment',
    icon: BadgeCheck,
  },
  {
    step: '04',
    title: 'MATCH',
    desc: 'Compare your resume with openings',
    icon: Briefcase,
  },
];

function LoginForm() {
  const searchParams = useSearchParams();
  const safeFrom = getUserAuthDestination(searchParams.get('from'));

  const { user, loading: userLoading, refreshUser } = useUserProfile();
  const { element: verificationWidget, takeToken } = useTurnstileChallenge('auth_login');
  const [awaitingVerification, setAwaitingVerification] = useState<{ user: FirebaseUser; method: 'google' | 'password' } | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [firebaseBusy, setFirebaseBusy] = useState(false);
  const [pendingLink, setPendingLink] = useState<{ user: FirebaseUser; method: 'google' | 'password' } | null>(null);
  const [linkPassword, setLinkPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [resetMessage, setResetMessage] = useState('');
  const [sendingReset, setSendingReset] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Escape key handling for Forgot Password modal
  useEffect(() => {
    if (!showForgotModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowForgotModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showForgotModal]);

  // If already authenticated, redirect immediately to dashboard
  useEffect(() => {
    if (!userLoading && user) {
      window.location.href = safeFrom;
    }
  }, [user, userLoading, safeFrom]);

  const completeFirebaseLogin = useCallback(async (
    firebaseUser: FirebaseUser,
    method: 'google' | 'password',
    legacyPassword?: string,
  ) => {
    let verification: string;
    try {
      verification = takeToken();
    } catch {
      if (!legacyPassword) setAwaitingVerification({ user: firebaseUser, method });
      setError('Complete the verification to finish signing in.');
      return;
    }
    setAwaitingVerification(null);
    const firebase = await import('@/lib/firebaseClient');
    try {
      const result = await firebase.exchangeFirebaseSession(firebaseUser, legacyPassword, verification);
      await firebase.clearFirebaseBrowserSession().catch(() => {});
      window.location.replace(method === 'password' && result.created && safeFrom === '/dashboard' ? '/onboarding' : safeFrom);
    } catch (err) {
      if (err instanceof firebase.FirebaseSessionError && err.code === 'verification-required') {
        if (!legacyPassword) setAwaitingVerification({ user: firebaseUser, method });
        setError(err.message);
        return;
      }
      if (err instanceof firebase.FirebaseSessionError && ['link-required', 'invalid-link-password'].includes(err.code)) {
        setPendingLink({ user: firebaseUser, method });
        setError(err.code === 'invalid-link-password' ? err.message : null);
        return;
      }
      setPendingLink(null);
      await firebase.clearFirebaseBrowserSession().catch(() => {});
      setError(firebase.firebaseErrorMessage(err));
    } finally {
      setLinkPassword('');
    }
  }, [safeFrom, takeToken]);

  useEffect(() => {
    if (!firebaseGoogleConfigured) return;
    try {
      if (sessionStorage.getItem(GOOGLE_REDIRECT_KEY) !== '1') return;
    } catch {
      return;
    }
    let active = true;
    void (async () => {
      setFirebaseBusy(true);
      try {
        const firebase = await import('@/lib/firebaseClient');
        const result = await firebase.finishGoogleSignIn();
        if (active && result) await completeFirebaseLogin(result, 'google');
        if (active && !result) setError('Google sign-in could not finish. Please try again.');
      } catch {
        if (active) setError('Google sign-in could not finish. Please try again.');
      } finally {
        if (active) setFirebaseBusy(false);
      }
    })();
    return () => { active = false; };
  }, [completeFirebaseLogin]);

  const handleGoogleSignIn = async () => {
    if (isLoading || firebaseBusy) return;
    setError(null);
    setFirebaseBusy(true);
    try {
      const firebase = await import('@/lib/firebaseClient');
      try {
        const result = await firebase.startGoogleSignIn();
        if (result) await completeFirebaseLogin(result, 'google');
      } catch (err) {
        setError(firebase.firebaseErrorMessage(err));
      }
    } catch {
      setError('Google sign-in could not load. Please try again.');
    } finally {
      setFirebaseBusy(false);
    }
  };

  const handleLink = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!pendingLink || !linkPassword || firebaseBusy) return;
    setError(null);
    setFirebaseBusy(true);
    try {
      await completeFirebaseLogin(pendingLink.user, pendingLink.method, linkPassword);
    } finally {
      setFirebaseBusy(false);
    }
  };

  const cancelLink = () => {
    setPendingLink(null);
    setLinkPassword('');
    setError(null);
    void import('@/lib/firebaseClient').then(firebase => firebase.clearFirebaseBrowserSession()).catch(() => {});
  };

  const sendPasswordReset = async () => {
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setResetMessage('Enter your email address on the sign-in form first.');
      return;
    }
    setSendingReset(true);
    setResetMessage('');
    try {
      const firebase = await import('@/lib/firebaseClient');
      await firebase.resetFirebasePassword(address);
      setResetMessage('If the address has a Firebase password account, check its inbox for the reset link.');
    } catch {
      setResetMessage('Could not send a reset email. Please try again.');
    } finally {
      setSendingReset(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent | React.MouseEvent) => {
    e?.preventDefault?.();
    if (isLoading || firebaseBusy) return;
    setError(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Please enter your email address.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      setError('Please enter a valid email address (e.g. name@example.com).');
      return;
    }

    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setIsLoading(true);

    try {
      const tabId =
        window.__sraTabSession?.getTabId?.() ||
        window.sessionStorage.getItem('sra_tab_id') ||
        undefined;
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-auth-verification': takeToken(),
          ...(tabId ? { 'X-Tab-Id': tabId } : {}),
        },
        body: JSON.stringify({ email: cleanEmail, password, tabId }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 401 && firebaseWebConfigured) {
        const firebase = await import('@/lib/firebaseClient');
        try {
          const firebaseUser = await firebase.signInWithFirebasePassword(cleanEmail, password);
          await completeFirebaseLogin(firebaseUser, 'password');
        } catch (err) {
          setError(firebase.firebaseErrorMessage(err));
        } finally {
          setIsLoading(false);
        }
        return;
      }

      if (!res.ok) {
        setError(data.message || 'Invalid email or password.');
        setIsLoading(false);
        return;
      }

      if (data.user && refreshUser) {
        await refreshUser(data.user);
      }

      window.location.replace(safeFrom);
    } catch (err) {
      setError(err instanceof Error && err.message === 'Complete the verification to continue.' ? err.message : 'Unable to connect to the authentication server. Please check your connection and retry.');
      setIsLoading(false);
    }
  };

  // If user is already loaded, show a minimal loading spinner while redirecting
  if (!userLoading && user) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)] mb-3" />
        <p className="text-xs text-[var(--text-secondary)] font-medium">
          Already signed in. Redirecting to your dashboard...
        </p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center relative z-10">
      {/* LEFT COLUMN: Premium Brand Experience & Product Visual (Desktop only ~58%) */}
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="reference-auth-story hidden lg:flex lg:col-span-7 flex-col justify-between space-y-7"
      >
        {/* Brand Header */}
        <div className="space-y-4">
          <Link
            href="/"
            className="inline-flex items-center gap-3 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-xl"
          >
            <div className="w-10 h-10 rounded-xl bg-[var(--accent)] flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform duration-200">
              <FileText className="w-5 h-5" />
            </div>
            <div className="flex flex-col leading-tight">
              <span className="font-extrabold tracking-tight text-base sm:text-lg text-[var(--text-primary)]">
                SMART RESUME
              </span>
              <span className="text-[10px] tracking-widest font-bold text-[var(--accent)] uppercase">
                CAREER PLATFORM
              </span>
            </div>
          </Link>

          <div className="pt-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md text-xs font-semibold bg-[var(--accent-subtle)] border border-[var(--border-color)] text-[var(--text-secondary)] mb-3 shadow-xs">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>CAREER WORKSPACE PLATFORM</span>
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-[var(--text-primary)] leading-[1.15]">
              Your next opportunity. <em>Starts with your story.</em>
            </h1>
            <p className="text-sm sm:text-base text-[var(--text-secondary)] mt-3 leading-relaxed max-w-xl">
              Work on your resume, check it against a role, and explore job opportunities.
            </p>
          </div>
        </div>

        {/* Informational Visual Journey Steps */}
        <div className="space-y-2 pt-1 hidden sm:block">
          <span className="text-[10px] font-bold tracking-widest text-[var(--text-secondary)] uppercase">
            Platform Workflow
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl">
            {CAREER_JOURNEY.slice(0, 4).map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-center gap-2.5 p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:border-[var(--accent)]/40 hover:bg-[var(--bg-secondary)] shadow-xs transition-[border-color,background-color] duration-200"
                >
                  <div className="w-7 h-7 rounded-lg bg-[var(--accent-subtle)] text-[var(--accent)] border border-[var(--accent)]/20 flex items-center justify-center shrink-0">
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9px] font-mono font-bold text-[var(--accent)]">
                        {item.step}
                      </span>
                      <span className="text-xs font-bold tracking-wider text-[var(--text-primary)]">
                        {item.title}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </motion.div>

      {/* RIGHT COLUMN: Elevated Glass Login Card (~42%) */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        className="lg:col-span-5 w-full max-w-md mx-auto"
      >
        <div className="reference-auth-form reference-panel rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-7 sm:p-9 shadow-sm relative overflow-hidden transition-[border-color,box-shadow] duration-200">
          {/* Mobile brand header (shown only when left hero is stacked) */}
          <div className="lg:hidden flex items-center justify-center gap-2.5 mb-6 pb-4 border-b border-[var(--border-color)]">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent)] flex items-center justify-center text-white shadow-sm">
              <FileText className="w-4 h-4" />
            </div>
            <div className="flex flex-col text-left leading-tight">
              <span className="font-extrabold text-xs tracking-tight text-[var(--text-primary)]">
                SMART RESUME
              </span>
              <span className="text-[9px] font-bold text-[var(--accent)] tracking-widest uppercase">
                CAREER PLATFORM
              </span>
            </div>
          </div>

          {/* Card Header */}
          <div className="mb-6">
            <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Welcome back
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1.5">
              Sign in to your career workspace.
            </p>
          </div>

          {/* Error Banner */}
          {error && (
            <div
              className="mb-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 text-[var(--color-error)] text-xs flex items-start gap-2.5"
              role="alert"
              id="auth-error"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed font-medium">{error}</span>
            </div>
          )}

          {verificationWidget}
          {awaitingVerification ? (
            <button type="button" className="btn-primary w-full min-h-11" disabled={firebaseBusy} onClick={async () => {
              setFirebaseBusy(true);
              try { await completeFirebaseLogin(awaitingVerification.user, awaitingVerification.method); }
              finally { setFirebaseBusy(false); }
            }}>Finish signing in</button>
          ) : pendingLink ? (
            <form onSubmit={handleLink} className="space-y-4">
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                Enter your existing Smart Resume AI password once to connect this sign-in to your account.
              </p>
              <div>
                <label htmlFor="link-password" className="mb-2 block text-sm font-semibold text-[var(--text-primary)]">
                  Smart Resume AI password
                </label>
                <input
                  id="link-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={linkPassword}
                  onChange={event => setLinkPassword(event.target.value)}
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--input-bg)] px-3 py-2.5 text-sm"
                />
              </div>
              <button type="submit" disabled={firebaseBusy} className="btn-primary w-full min-h-11 text-sm font-semibold disabled:opacity-50">
                {firebaseBusy ? 'Connecting…' : 'Connect and sign in'}
              </button>
              <button type="button" disabled={firebaseBusy} onClick={cancelLink} className="btn-secondary w-full min-h-11 text-sm">
                Cancel
              </button>
            </form>
          ) : (
          <>
          {firebaseGoogleConfigured && (
            <>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={!mounted || firebaseBusy || isLoading}
                className="btn-secondary flex h-11 w-full items-center justify-center gap-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
              >
                {firebaseBusy ? <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" /> : (
                  <svg aria-hidden="true" viewBox="0 0 48 48" className="h-[18px] w-[18px]">
                    <path fill="#4285F4" d="M43.61 24.46c0-1.4-.12-2.74-.36-4.03H24v7.63h11a9.4 9.4 0 0 1-4.08 6.17v5.13h6.61c3.87-3.56 6.08-8.8 6.08-14.9Z" />
                    <path fill="#34A853" d="M24 44c5.51 0 10.13-1.83 13.5-4.64l-6.61-5.13c-1.83 1.23-4.16 1.97-6.89 1.97-5.33 0-9.85-3.6-11.47-8.44H5.71v5.3A20 20 0 0 0 24 44Z" />
                    <path fill="#FBBC05" d="M12.53 27.76A12 12 0 0 1 11.9 24c0-1.3.22-2.56.62-3.76v-5.3H5.71a20 20 0 0 0 0 18.12l6.82-5.3Z" />
                    <path fill="#EA4335" d="M24 11.8c3.01 0 5.7 1.03 7.83 3.06l5.85-5.85C34.13 5.71 29.51 4 24 4A20 20 0 0 0 5.71 14.94l6.82 5.3C14.15 15.4 18.67 11.8 24 11.8Z" />
                  </svg>
                )}
                Continue with Google
              </button>
              <div className="my-5 flex items-center gap-3 text-xs text-[var(--text-secondary)]">
                <span className="flex-1 border-t border-[var(--border-color)]" />
                <span>or sign in with email</span>
                <span className="flex-1 border-t border-[var(--border-color)]" />
              </div>
            </>
          )}

          <form
            onSubmit={handleSubmit}
            className="space-y-4"
          >
            {/* Email Field */}
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-2"
              >
                Email Address
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-secondary)]">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  readOnly={!mounted}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="name@example.com"
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? 'auth-error' : undefined}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 shadow-xs transition-colors"
                />
              </div>
            </div>

            {/* Password Field */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="password"
                  className="block text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => { setResetMessage(''); setShowForgotModal(true); }}
                  className="text-xs font-medium text-[var(--accent)] hover:underline focus:outline-none cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-secondary)]">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  readOnly={!mounted}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="••••••••••••"
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? 'auth-error' : undefined}
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 shadow-xs transition-colors"
                />
                <button
                  type="button"
                  id="toggle-password"
                  onClick={(e) => {
                    e.preventDefault();
                    setShowPassword((prev) => !prev);
                  }}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded z-10"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  tabIndex={0}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              data-magnetic="true"
              disabled={isLoading || firebaseBusy}
              className="btn-primary w-full mt-2 h-[44px] px-4 text-sm font-semibold shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
          </>
          )}

          {/* Divider */}
          <div className="relative my-6 text-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[var(--glass-border)]" />
            </div>
            <span className="relative px-3 bg-[var(--glass-bg-elevated)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)] font-medium">
              New to Smart Resume AI?
            </span>
          </div>

          {/* Create Account Link */}
          <Link
            href={`/register${safeFrom !== '/dashboard' ? `?from=${encodeURIComponent(safeFrom)}` : ''}`}
            className="btn-secondary w-full py-2.5 px-4 text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Create an account →</span>
          </Link>

          {/* Admin Footnote */}
          <div className="text-center mt-5 pt-4 border-t border-[var(--glass-border)]">
            <p className="text-[11px] text-[var(--text-secondary)]">
              Need administrative access?{' '}
              <Link
                href="/admin/login"
                className="text-[var(--accent)] hover:underline font-semibold"
              >
                Admin Portal →
              </Link>
            </p>
          </div>
        </div>
      </motion.div>

      {/* Forgot Password Information Modal */}
      {showForgotModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-password-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--text-primary)]/40"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="reference-panel w-full max-w-md rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--glass-border)]">
              <div className="flex items-center gap-2 text-[var(--accent)]">
                <HelpCircle className="w-5 h-5" />
                <h3 id="forgot-password-title" className="font-bold text-base text-[var(--text-primary)]">
                  Password Recovery Notice
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-bg)] cursor-pointer transition-colors"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs sm:text-sm text-[var(--text-secondary)] space-y-2.5 leading-relaxed">
              {firebaseWebConfigured && (
                <>
                  <p>For a Firebase password account, enter your email on the sign-in form and request a reset link.</p>
                  <button
                    type="button"
                    onClick={sendPasswordReset}
                    disabled={sendingReset}
                    className="btn-secondary px-3 py-2 text-xs font-semibold disabled:opacity-50"
                  >
                    {sendingReset ? 'Sending…' : 'Send reset email'}
                  </button>
                  {resetMessage && <p role="status">{resetMessage}</p>}
                </>
              )}
              <p>
                For an original Smart Resume AI password, contact an administrator for help recovering your account.
              </p>
              <p className="p-3 rounded-xl bg-[var(--glass-bg)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)]">
                <strong>Tip:</strong> If you are already logged in on another device or remember your current password, you can change it anytime in your dashboard profile.
              </p>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold hover:bg-[var(--accent-hover)] transition-colors cursor-pointer shadow-xs"
              >
                Understood
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center px-4 sm:px-6 lg:px-8 py-10 bg-[var(--bg-primary)] text-[var(--text-primary)] relative overflow-hidden">
      <Suspense
        fallback={
          <div className="flex items-center justify-center py-24">
            <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </div>
  );
}
