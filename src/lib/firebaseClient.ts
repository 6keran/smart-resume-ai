'use client';

import { checkNewPassword, PasswordPolicyError } from './passwordPolicy';
import { getApps, initializeApp } from 'firebase/app';
import {
  browserPopupRedirectResolver,
  browserSessionPersistence,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getRedirectResult,
  GoogleAuthProvider,
  initializeAuth,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import type { UserProfileData } from '@/components/user/UserContext';
import { firebaseGoogleConfigured, firebaseWebConfig, GOOGLE_REDIRECT_KEY } from './firebaseConfig';

let auth: Auth | undefined;
let redirectResult: Promise<User | null> | undefined;

function getFirebaseAuth(): Auth {
  if (auth) return auth;
  if (!firebaseGoogleConfigured) throw new Error('Firebase sign-in is unavailable.');

  const appName = 'smart-resume-auth';
  const app = getApps().find((existing) => existing.name === appName) ?? initializeApp(firebaseWebConfig, appName);
  auth = initializeAuth(app, {
    persistence: browserSessionPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  });

  const emulatorHost = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST;
  if (process.env.NODE_ENV !== 'production' && firebaseWebConfig.projectId?.startsWith('demo-') &&
      emulatorHost && /^(localhost|127\.0\.0\.1):\d+$/.test(emulatorHost)) {
    connectAuthEmulator(auth, `http://${emulatorHost}`);
  }
  return auth;
}

function errorCode(error: unknown): string {
  return error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
}

export class FirebaseSessionError extends Error {
  constructor(message: string, readonly code: string) {
    super(message);
  }
}

export function firebaseErrorMessage(error: unknown): string {
  if (error instanceof PasswordPolicyError || error instanceof FirebaseSessionError) return error.message;
  switch (errorCode(error)) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password.';
    case 'auth/email-already-in-use':
    case 'auth/account-exists-with-different-credential':
      return 'Continue with your usual sign-in method or check your email for a verification link.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in was canceled. You can try again.';
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return 'Choose a stronger password and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a few minutes, then try again.';
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is disabled in Firebase Authentication for this project. Enable Email/Password in Firebase Console or continue with Google.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Authentication. Open the app on localhost or add this domain in Firebase Console.';
    case 'auth/network-request-failed':
      return 'Could not connect to Firebase. Check your connection and try again.';
    default: {
      console.error('[Firebase Client] Unexpected auth error:', error);
      const code = errorCode(error);
      if (/^[a-z0-9/_-]{1,64}$/i.test(code)) {
        return `Firebase authentication could not finish (${code}). Please try again.`;
      }
      const detail = (error instanceof Error ? error.message : String(error ?? '')).trim().slice(0, 160);
      return detail
        ? `Firebase authentication could not finish: ${detail}`
        : 'Firebase authentication could not finish. Please try again.';
    }
  }
}

export async function startGoogleSignIn(): Promise<User | null> {
  const firebaseAuth = getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    return (await signInWithPopup(firebaseAuth, provider)).user;
  } catch (error) {
    if (!['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(errorCode(error))) {
      throw error;
    }
    sessionStorage.setItem(GOOGLE_REDIRECT_KEY, '1');
    try {
      await signInWithRedirect(firebaseAuth, provider);
      return null;
    } catch (redirectError) {
      sessionStorage.removeItem(GOOGLE_REDIRECT_KEY);
      throw redirectError;
    }
  }
}

export function finishGoogleSignIn(): Promise<User | null> {
  // React can subscribe twice during development. Consume the redirect result once.
  return redirectResult ??= getRedirectResult(getFirebaseAuth())
    .then(result => result?.user ?? null)
    .finally(() => sessionStorage.removeItem(GOOGLE_REDIRECT_KEY));
}

export async function signInWithFirebasePassword(email: string, password: string): Promise<User> {
  return (await signInWithEmailAndPassword(getFirebaseAuth(), email, password)).user;
}

export async function registerFirebasePassword(email: string, password: string, name: string): Promise<void> {
  await checkNewPassword(password);
  const firebaseAuth = getFirebaseAuth();
  try {
    let user: User;
    try {
      ({ user } = await createUserWithEmailAndPassword(firebaseAuth, email, password));
    } catch (error) {
      if (errorCode(error) !== 'auth/email-already-in-use') throw error;
      // Resume an earlier submission if the first verification email could not be delivered.
      try {
        ({ user } = await signInWithEmailAndPassword(firebaseAuth, email, password));
      } catch (signInError) {
        if (['auth/invalid-credential', 'auth/user-disabled', 'auth/user-not-found', 'auth/wrong-password'].includes(errorCode(signInError))) return;
        throw signInError;
      }
      if (user.emailVerified) return;
    }
    await updateProfile(user, { displayName: name });
    await sendEmailVerification(user, { url: new URL('/login', window.location.origin).href });
  } finally {
    await clearFirebaseBrowserSession().catch(() => {});
  }
}

export async function resetFirebasePassword(email: string): Promise<void> {
  await sendPasswordResetEmail(getFirebaseAuth(), email, { url: new URL('/login', window.location.origin).href })
    .catch(error => {
      if (errorCode(error) !== 'auth/user-not-found') throw error;
    });
}

export async function changeFirebasePassword(email: string, currentPassword: string, newPassword: string): Promise<void> {
  try {
    await checkNewPassword(newPassword);
    const firebaseUser = await signInWithFirebasePassword(email, currentPassword);
    await updatePassword(firebaseUser, newPassword);
  } finally {
    await clearFirebaseBrowserSession().catch(() => {});
  }
}

export async function clearFirebaseBrowserSession(): Promise<void> {
  try {
    sessionStorage.removeItem(GOOGLE_REDIRECT_KEY);
  } catch {}
  await signOut(getFirebaseAuth());
}

export async function exchangeGoogleIdToken(idToken: string, legacyPassword?: string, verification?: string): Promise<{
  user: UserProfileData;
  created: boolean;
}> {
  let tabId = window.__sraTabSession?.getTabId() ?? sessionStorage.getItem('sra_tab_id');
  if (!tabId) {
    tabId = `t_${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`;
    try {
      sessionStorage.setItem('sra_tab_id', tabId);
    } catch {}
  }
  const response = await fetch('/api/auth/firebase', {
    method: 'POST',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      ...(verification ? { 'x-auth-verification': verification } : {}),
      ...(tabId ? { 'X-Tab-Id': tabId } : {}),
    },
    body: JSON.stringify({ legacyPassword }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new FirebaseSessionError(data.message || 'Unable to finish sign-in.', data.code || '');
  }
  return data;
}

export async function exchangeFirebaseSession(firebaseUser: User, legacyPassword?: string, verification?: string): Promise<{
  user: UserProfileData;
  created: boolean;
}> {
  const idToken = await firebaseUser.getIdToken();
  return exchangeGoogleIdToken(idToken, legacyPassword, verification);
}
