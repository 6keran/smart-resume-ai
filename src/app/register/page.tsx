'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  FileText,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  ArrowRight,
  Loader2,
  AlertCircle,
  FileSearch,
  Wand2,
  BadgeCheck,
  Briefcase,
  ShieldCheck,
} from 'lucide-react';
import { useUserProfile } from '@/components/user/UserContext';
import { useTurnstileChallenge } from '@/components/ats/useAtsChallenge';
import { firebaseGoogleConfigured, firebaseWebConfigured, GOOGLE_REDIRECT_KEY } from '@/lib/firebaseConfig';
import { getUserAuthDestination } from '@/lib/userAuthDestination';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { motion } from 'framer-motion';

const PLATFORM_HIGHLIGHTS = [
  {
    step: '01',
    title: 'ANALYZE',
    desc: 'Review resume structure and keywords',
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
    desc: 'Search openings and review matches',
    icon: Briefcase,
  },
];

function RegisterForm() {
  const searchParams = useSearchParams();
  const safeFrom = getUserAuthDestination(searchParams.get('from'));

  const { user, loading: userLoading } = useUserProfile();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [firebaseBusy, setFirebaseBusy] = useState(false);
  const [pendingLink, setPendingLink] = useState<{ user: FirebaseUser; method: 'google' | 'password' } | null>(null);
  const [linkPassword, setLinkPassword] = useState('');
  const [awaitingVerification, setAwaitingVerification] = useState<{ user: FirebaseUser; method: 'google' | 'password' } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [verificationEmail, setVerificationEmail] = useState('');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // If already authenticated on page load, redirect immediately to dashboard
  useEffect(() => {
    if (!userLoading && user && !isLoading && !firebaseBusy) {
      window.location.href = safeFrom;
    }
  }, [user, userLoading, safeFrom, isLoading, firebaseBusy]);

  const { element: verificationWidget, takeToken } = useTurnstileChallenge('auth_register');

  const completeFirebaseSignup = useCallback(async (
    firebaseUser: FirebaseUser,
    method: 'google' | 'password',
    legacyPassword?: string,
  ) => {
    let verification: string;
    try {
      verification = takeToken();
    } catch {
      if (!legacyPassword) setAwaitingVerification({ user: firebaseUser, method });
      setError('Complete the verification to finish creating your account.');
      return;
    }
    setAwaitingVerification(null);
    const firebase = await import('@/lib/firebaseClient');
    try {
      const result = await firebase.exchangeFirebaseSession(firebaseUser, legacyPassword, verification);
      await firebase.clearFirebaseBrowserSession().catch(() => {});
      const destination = result.created && safeFrom === '/dashboard' ? '/onboarding' : safeFrom;
      window.location.replace(destination);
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
        if (active && result) await completeFirebaseSignup(result, 'google');
        if (active && !result) setError('Google sign-in could not finish. Please try again.');
      } catch {
        if (active) setError('Google sign-in could not finish. Please try again.');
      } finally {
        if (active) setFirebaseBusy(false);
      }
    })();
    return () => { active = false; };
  }, [completeFirebaseSignup]);

  const handleGoogleSignIn = async () => {
    if (isLoading || firebaseBusy) return;
    setError(null);
    setFirebaseBusy(true);
    try {
      const firebase = await import('@/lib/firebaseClient');
      try {
        const result = await firebase.startGoogleSignIn();
        if (result) await completeFirebaseSignup(result, 'google');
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
      await completeFirebaseSignup(pendingLink.user, pendingLink.method, linkPassword);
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
  const handleSubmit = async (e?: React.FormEvent | React.MouseEvent) => {
    e?.preventDefault?.();
    if (isLoading) return;
    setError(null);

    const cleanName = fullName.trim();
    const cleanEmail = email.trim();

    if (!cleanName || cleanName.length < 2) {
      setError('Please provide your real full name (at least 2 characters).');
      return;
    }
    if (cleanName.length > 70) {
      setError('Full name cannot exceed 70 characters.');
      return;
    }

    if (!cleanEmail) {
      setError('Please enter your email address.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      setError('Please enter a valid email address (e.g. name@example.com).');
      return;
    }

    if (!password || password.length < 10) {
      setError('Password must be at least 10 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match. Please verify your password.');
      return;
    }

    setIsLoading(true);
    setVerificationEmail('');

    try {
      let verification: string;
      try { verification = takeToken(); }
      catch { setError('Complete the verification to continue.'); setIsLoading(false); return; }
      if (firebaseWebConfigured) {
        const check = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-auth-verification': verification },
          body: JSON.stringify({ intent: 'firebase-registration' }),
        });
        if (!check.ok) {
          const result = await check.json().catch(() => ({}));
          setError(result.message || 'Account verification failed. Please try again.');
          setIsLoading(false);
          return;
        }
        const firebase = await import('@/lib/firebaseClient');
        try {
          await firebase.registerFirebasePassword(cleanEmail, password, cleanName);
          setVerificationEmail(cleanEmail);
          setPassword('');
          setConfirmPassword('');
        } catch (err) {
          setError(firebase.firebaseErrorMessage(err));
        } finally {
          setIsLoading(false);
        }
        return;
      }

      const tabId =
        window.__sraTabSession?.getTabId?.() ||
        window.sessionStorage.getItem('sra_tab_id') ||
        undefined;
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-auth-verification': verification,
          ...(tabId ? { 'X-Tab-Id': tabId } : {}),
        },
        body: JSON.stringify({
          fullName: cleanName,
          email: cleanEmail,
          password,
          confirmPassword,
          tabId,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.message || 'Registration failed. Please try again.');
        setIsLoading(false);
        return;
      }

      const destination = safeFrom === '/dashboard' ? '/onboarding' : safeFrom;
      window.location.replace('/login?from=' + encodeURIComponent(destination));
    } catch {
      setError('Unable to reach the registration server. Please check your network connection.');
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

  if (verificationEmail) {
    return (
      <section className="reference-panel mx-auto w-full max-w-md rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-7 sm:p-9">
        <Mail className="mb-4 h-7 w-7 text-[var(--accent)]" aria-hidden="true" />
        <h1 className="mb-2 text-2xl font-bold text-[var(--text-primary)]">Check your email</h1>
        <p role="status" className="mb-6 break-words text-sm leading-relaxed text-[var(--text-secondary)]">
          If <strong>{verificationEmail}</strong> needs verification, check your inbox for a link. Then sign in with your usual method.
        </p>
        <Link href={`/login${safeFrom !== '/dashboard' ? `?from=${encodeURIComponent(safeFrom)}` : ''}`} className="btn-primary flex min-h-11 items-center justify-center">
          Go to sign in
        </Link>
      </section>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center relative z-10">
      {/* LEFT COLUMN: Premium Brand Experience & Journey (~55%) */}
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="reference-auth-story hidden lg:flex lg:col-span-7 flex-col justify-between space-y-8"
      >
        {/* Brand Header */}
        <div className="space-y-4">
          <Link
            href="/"
            className="inline-flex items-center gap-3 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-xl"
          >
            <div className="w-11 h-11 rounded-xl bg-[var(--accent)] flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform duration-200">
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
              Save your resumes, analysis results, and application history in one account.
            </p>
          </div>
        </div>

        {/* Informational Workflow Highlights (No fake numbers) */}
        <div className="space-y-3 pt-1">
          <span className="text-[10px] font-bold tracking-widest text-[var(--text-secondary)] uppercase">
            Platform Workflow
          </span>

          <div className="grid grid-cols-1 gap-2.5 max-w-lg">
            {PLATFORM_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="group flex items-center gap-3.5 p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:border-[var(--accent)]/40 hover:bg-[var(--bg-secondary)] shadow-xs transition-[border-color,background-color] duration-200"
                >
                  <div className="w-8 h-8 rounded-lg bg-[var(--accent-subtle)] text-[var(--accent)] border border-[var(--accent)]/20 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono font-bold text-[var(--accent)]">
                        {item.step}
                      </span>
                      <span className="text-xs font-bold tracking-wider text-[var(--text-primary)]">
                        {item.title}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </motion.div>

      {/* RIGHT COLUMN: Elevated Glass Register Card (~45%) */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        className="lg:col-span-5 w-full max-w-md mx-auto"
      >
        <div className="reference-auth-form reference-panel rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-7 sm:p-9 shadow-sm relative overflow-hidden transition-[border-color,box-shadow] duration-200">
          {/* Mobile brand header */}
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
              Create your account
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1.5">
              Start building your smarter career profile.
            </p>
          </div>

          {/* Error Banner */}
          {error && (
            <div
              className="mb-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 text-[var(--color-error)] text-xs flex items-start gap-2.5"
              role="alert"
              id="register-error"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed font-medium">{error}</span>
            </div>
          )}

          {pendingLink ? (
            <form onSubmit={handleLink} className="space-y-4">
              <p className="text-sm text-[var(--text-secondary)]">
                An account already exists for <span className="font-semibold text-[var(--text-primary)]">{pendingLink.user.email}</span>. Enter your existing password once to connect Google sign-in.
              </p>
              <div>
                <label htmlFor="link-password" className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                  Current Password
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
                {firebaseBusy ? 'Connecting…' : 'Connect and continue'}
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
                <span>or register with email</span>
                <span className="flex-1 border-t border-[var(--border-color)]" />
              </div>
            </>
          )}

          {/* Form */}
          <form
            onSubmit={handleSubmit}
            className="space-y-4"
          >
            {/* Full Name */}
            <div>
              <label
                htmlFor="fullName"
                className="block text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-2"
              >
                Full Name
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-secondary)]">
                  <User className="w-4 h-4" />
                </div>
                <input
                  id="fullName"
                  type="text"
                  required
                  autoComplete="name"
                  readOnly={!mounted}
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Rahul Sharma"
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? 'register-error' : undefined}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 shadow-xs transition-colors"
                />
              </div>
            </div>

            {/* Email Address */}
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
                  placeholder="rahul.sharma@email.com"
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? 'register-error' : undefined}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 shadow-xs transition-colors"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-2"
              >
                Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-secondary)]">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  readOnly={!mounted}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="At least 10 characters"
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? 'register-error' : undefined}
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

            {/* Confirm Password */}
            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-2"
              >
                Confirm Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-secondary)]">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  readOnly={!mounted}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Repeat your password"
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? 'register-error' : undefined}
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 shadow-xs transition-colors"
                />
                <button
                  type="button"
                  id="toggle-confirm-password"
                  onClick={(e) => {
                    e.preventDefault();
                    setShowConfirmPassword((prev) => !prev);
                  }}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded z-10"
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showConfirmPassword}
                  tabIndex={0}
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {verificationWidget}
            {awaitingVerification ? (
              <button type="button" className="btn-primary w-full min-h-11 text-sm font-semibold" disabled={firebaseBusy} onClick={async () => {
                setFirebaseBusy(true);
                try { await completeFirebaseSignup(awaitingVerification.user, awaitingVerification.method); } finally { setFirebaseBusy(false); }
              }}>{firebaseBusy ? 'Finishing…' : 'Continue'}</button>
            ) : null}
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
                  <span>Creating Account...</span>
                </>
              ) : (
                <>
                  <span>Create Account</span>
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
              Already have an account?
            </span>
          </div>

          {/* Sign In Link */}
          <Link
            href={`/login${safeFrom !== '/dashboard' ? `?from=${encodeURIComponent(safeFrom)}` : ''}`}
            className="btn-secondary w-full py-2.5 px-4 text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Sign in →</span>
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
    </div>
  );
}

export default function RegisterPage() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center px-4 sm:px-6 lg:px-8 py-10 bg-[var(--bg-primary)] text-[var(--text-primary)] relative overflow-hidden">
      {/* Top Bar with Theme Toggle */}
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-30 flex items-center gap-2">
        <ThemeToggle variant="segmented" />
      </div>
      {/* Background Grid Pattern */}
      <div
        className="absolute inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
          backgroundSize: '32px 32px',
        }}
      />


      <Suspense
        fallback={
          <div className="flex items-center justify-center py-24">
            <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
          </div>
        }
      >
        <RegisterForm />
      </Suspense>
    </div>
  );
}
