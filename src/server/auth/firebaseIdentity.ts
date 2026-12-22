import 'server-only';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth, type DecodedIdToken } from 'firebase-admin/auth';
import { firebaseGoogleConfigured, firebaseWebConfig } from '@/lib/firebaseConfig';

export type FirebaseProvider = 'google.com' | 'password';

export interface FirebaseIdentity {
  uid: string;
  email: string;
  name: string | null;
  photoUrl: string | null;
  provider: FirebaseProvider;
}

export class FirebaseVerificationError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: 'invalid-token' | 'email-unverified' | 'firebase-unavailable',
  ) {
    super(message);
  }
}

const APP_NAME = 'smart-resume-auth';
const INVALID_CREDENTIAL_CODES = new Set([
  'auth/argument-error',
  'auth/id-token-expired',
  'auth/id-token-revoked',
  'auth/invalid-id-token',
  'auth/user-disabled',
  'auth/user-not-found',
]);

function firebaseUnavailable() {
  return new FirebaseVerificationError('Firebase sign-in is temporarily unavailable.', 503, 'firebase-unavailable');
}

function readCredential(value: string | undefined): string {
  const trimmed = value?.trim() || '';
  const quote = trimmed[0];
  if (trimmed.length >= 2 && (quote === '"' || quote === "'") && trimmed.endsWith(quote)) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function readPrivateKey(value: string | undefined): string {
  return readCredential(value).replace(/\\r\\n|\\[rn]/g, '\n').replace(/\r\n?/g, '\n').trim();
}

function adminErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error &&
      typeof error.code === 'string' && /^[a-z0-9][a-z0-9/_-]{0,79}$/i.test(error.code)) {
    return error.code;
  }
  return 'unknown';
}

function logAdminError(stage: 'initialization' | 'token verification', error: unknown, idToken?: string) {
  const heading = '[Firebase Auth] Admin ' + stage + ' failed (' + adminErrorCode(error) + ').';
  if (process.env.NODE_ENV !== 'development' || !(error instanceof Error)) {
    console.error(heading);
    return;
  }

  // Log the message only. SDK error objects can also carry requests and credentials.
  let message = error.message;
  const key = process.env.FIREBASE_PRIVATE_KEY;
  for (const secret of [idToken, readCredential(process.env.FIREBASE_CLIENT_EMAIL), key, readPrivateKey(key)]) {
    if (secret) message = message.replaceAll(secret, '[redacted]');
  }
  message = message
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[redacted private key]')
    .replace(/\b(?:Bearer\s+\S+|ya29\.[\w.-]+|eyJ[\w-]+\.[\w-]+\.[\w-]*)/gi, '[redacted token]');
  console.error(heading, message.slice(0, 1000));
}

function getFirebaseAdminAuth(): Auth {
  const projectId = firebaseWebConfig.projectId;
  if (!firebaseGoogleConfigured || !projectId) {
    throw new Error('Set the Firebase web app variables, including NEXT_PUBLIC_FIREBASE_PROJECT_ID, in the project environment.');
  }

  const emulatorHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  if (emulatorHost && (
    process.env.NODE_ENV === 'production' || process.env.VERCEL ||
    !projectId.startsWith('demo-') || !/^(localhost|127\.0\.0\.1):\d+$/.test(emulatorHost)
  )) {
    throw new Error('FIREBASE_AUTH_EMULATOR_HOST requires a loopback host and a demo project in local development.');
  }

  const existingApp = getApps().find((app) => app.name === APP_NAME);
  if (existingApp) return getAuth(existingApp);
  if (emulatorHost) return getAuth(initializeApp({ projectId }, APP_NAME));

  const clientEmail = readCredential(process.env.FIREBASE_CLIENT_EMAIL);
  const privateKey = readPrivateKey(process.env.FIREBASE_PRIVATE_KEY);
  const missing = [!clientEmail && 'FIREBASE_CLIENT_EMAIL', !privateKey && 'FIREBASE_PRIVATE_KEY'].filter(Boolean);
  if (missing.length) throw new Error('Set ' + missing.join(' and ') + ' in the server environment.');

  return getAuth(initializeApp({ projectId, credential: cert({ projectId, clientEmail, privateKey }) }, APP_NAME));
}

function googlePhotoUrl(picture: unknown): string | null {
  if (typeof picture !== 'string' || picture.length > 2048) return null;
  try {
    const url = new URL(picture);
    return url.protocol === 'https:' && /^lh\d+\.googleusercontent\.com$/.test(url.hostname) &&
      !url.username && !url.password && !url.port ? url.href : null;
  } catch {
    return null;
  }
}

export async function verifyFirebaseIdentity(idToken: string): Promise<FirebaseIdentity> {
  let auth: Auth;
  try {
    auth = getFirebaseAdminAuth();
  } catch (error) {
    logAdminError('initialization', error, idToken);
    throw firebaseUnavailable();
  }

  let claims: DecodedIdToken;
  try {
    claims = await auth.verifyIdToken(idToken, true);
  } catch (error) {
    if (INVALID_CREDENTIAL_CODES.has(adminErrorCode(error))) {
      if (process.env.NODE_ENV === 'development') logAdminError('token verification', error, idToken);
      throw new FirebaseVerificationError('Sign in again to verify your Firebase account.', 401, 'invalid-token');
    }
    logAdminError('token verification', error, idToken);
    throw firebaseUnavailable();
  }

  const provider = claims.firebase.sign_in_provider;
  if (claims.firebase.tenant || (provider !== 'google.com' && provider !== 'password')) {
    throw new FirebaseVerificationError('This Firebase sign-in method is unavailable.', 401, 'invalid-token');
  }

  const email = claims.email?.trim().toLowerCase();
  if (claims.email_verified !== true || !email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new FirebaseVerificationError('Verify your email address, then sign in again.', 403, 'email-unverified');
  }

  return {
    uid: claims.uid,
    email,
    name: typeof claims.name === 'string' ? claims.name.replaceAll('\0', '').trim().slice(0, 70) || null : null,
    photoUrl: provider === 'google.com' ? googlePhotoUrl(claims.picture) : null,
    provider,
  };
}
