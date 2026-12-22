import 'server-only';
import { createRemoteJWKSet, decodeJwt, errors as joseErrors, jwtVerify, type JWTPayload } from 'jose';
import { firebaseGoogleConfigured, firebaseWebConfig, googleClientId } from '@/lib/firebaseConfig';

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

const GOOGLE_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const GOOGLE_JWKS_URL = new URL('https://www.googleapis.com/oauth2/v3/certs');
const FIREBASE_JWKS_URL = new URL(
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
);

const INVALID_TOKEN_JOSE_CODES = new Set([
  'ERR_JWT_EXPIRED',
  'ERR_JWT_CLAIM_VALIDATION_FAILED',
  'ERR_JWT_INVALID',
  'ERR_JWS_INVALID',
  'ERR_JWS_SIGNATURE_VERIFICATION_FAILED',
  'ERR_JWKS_NO_MATCHING_KEY',
  'ERR_JWKS_MULTIPLE_MATCHING_KEYS',
]);

let cachedGoogleJwks: ReturnType<typeof createRemoteJWKSet> | undefined;
let cachedFirebaseJwks: ReturnType<typeof createRemoteJWKSet> | undefined;

function getGoogleJwks() {
  return cachedGoogleJwks ??= createRemoteJWKSet(GOOGLE_JWKS_URL);
}

function getFirebaseJwks() {
  return cachedFirebaseJwks ??= createRemoteJWKSet(FIREBASE_JWKS_URL);
}

function firebaseUnavailable() {
  return new FirebaseVerificationError('Firebase sign-in is temporarily unavailable.', 503, 'firebase-unavailable');
}

function invalidTokenError() {
  return new FirebaseVerificationError('Sign in again to verify your Firebase account.', 401, 'invalid-token');
}

function getConfiguredGoogleClientId(): string {
  const clientId = (process.env.GOOGLE_CLIENT_ID || googleClientId).trim();
  if (!clientId) {
    throw new Error('Set NEXT_PUBLIC_GOOGLE_CLIENT_ID or GOOGLE_CLIENT_ID in the environment.');
  }
  return clientId;
}

function getConfiguredProjectId(): string {
  const projectId = (firebaseWebConfig.projectId || process.env.FIREBASE_PROJECT_ID || '').trim();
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
  return projectId;
}

function adminErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error &&
      typeof error.code === 'string' && /^[a-z0-9/_-]{1,80}$/i.test(error.code)) {
    return error.code;
  }
  return 'unknown';
}

function logVerificationError(stage: 'configuration' | 'token verification', error: unknown, idToken?: string) {
  const heading = '[Firebase Auth] ' + stage + ' failed (' + adminErrorCode(error) + ').';
  if (process.env.NODE_ENV !== 'development' || !(error instanceof Error)) {
    console.error(heading);
    return;
  }

  let message = error.message;
  if (idToken) message = message.replaceAll(idToken, '[redacted]');
  message = message.replace(/\b(?:Bearer\s+\S+|ya29\.[\w.-]+|eyJ[\w-]+\.[\w-]+\.[\w-]*)/gi, '[redacted token]');
  console.error(heading, message.slice(0, 1000));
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

interface FirebaseJwtClaims extends JWTPayload {
  auth_time?: unknown;
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
  picture?: unknown;
  firebase?: {
    sign_in_provider?: unknown;
    tenant?: unknown;
  };
}

export async function verifyFirebaseIdentity(idToken: string): Promise<FirebaseIdentity> {
  if (!idToken || typeof idToken !== 'string') {
    throw invalidTokenError();
  }

  let unverifiedIssuer = '';
  try {
    unverifiedIssuer = String(decodeJwt(idToken).iss ?? '').trim();
  } catch {
    throw invalidTokenError();
  }

  const isGoogleIdToken = GOOGLE_ISSUERS.has(unverifiedIssuer);

  let expectedIssuer: string | string[];
  let expectedAudience: string;
  try {
    if (isGoogleIdToken) {
      expectedIssuer = ['https://accounts.google.com', 'accounts.google.com'];
      expectedAudience = getConfiguredGoogleClientId();
    } else {
      const projectId = getConfiguredProjectId();
      expectedIssuer = `https://securetoken.google.com/${projectId}`;
      expectedAudience = projectId;
    }
  } catch (error) {
    logVerificationError('configuration', error, idToken);
    throw firebaseUnavailable();
  }

  let claims: FirebaseJwtClaims;
  try {
    const { payload } = await jwtVerify(idToken, isGoogleIdToken ? getGoogleJwks() : getFirebaseJwks(), {
      algorithms: ['RS256'],
      issuer: expectedIssuer,
      audience: expectedAudience,
      clockTolerance: 30,
    });
    claims = payload as FirebaseJwtClaims;
  } catch (error) {
    if (error instanceof joseErrors.JOSEError && INVALID_TOKEN_JOSE_CODES.has(error.code)) {
      if (process.env.NODE_ENV === 'development') logVerificationError('token verification', error, idToken);
      throw invalidTokenError();
    }
    logVerificationError('token verification', error, idToken);
    throw firebaseUnavailable();
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof claims.sub !== 'string' || !claims.sub.trim() || claims.sub.length > 128) {
    throw invalidTokenError();
  }
  if (typeof claims.auth_time === 'number' && claims.auth_time > nowSec + 60) {
    throw invalidTokenError();
  }

  let provider: FirebaseProvider;
  if (isGoogleIdToken) {
    provider = 'google.com';
  } else {
    const fbProvider = claims.firebase?.sign_in_provider;
    if (claims.firebase?.tenant || (fbProvider !== 'google.com' && fbProvider !== 'password')) {
      throw new FirebaseVerificationError('This Firebase sign-in method is unavailable.', 401, 'invalid-token');
    }
    provider = fbProvider;
  }

  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  if (claims.email_verified !== true || !email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new FirebaseVerificationError('Verify your email address, then sign in again.', 403, 'email-unverified');
  }

  return {
    uid: claims.sub,
    email,
    name: typeof claims.name === 'string' ? claims.name.replaceAll('\0', '').trim().slice(0, 70) || null : null,
    photoUrl: provider === 'google.com' ? googlePhotoUrl(claims.picture) : null,
    provider,
  };
}
