export const firebaseWebConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim(),
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim(),
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim(),
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim(),
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim(),
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim(),
};

const firebaseEmulatorConfigured = Boolean(
  firebaseWebConfig.projectId?.startsWith('demo-') &&
  process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST?.trim(),
);

const firebaseExplicitlyEnabled =
  process.env.NEXT_PUBLIC_ENABLE_FIREBASE_AUTH === 'true' || firebaseEmulatorConfigured;

export const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || '';
export const googleOAuthConfigured = Boolean(googleClientId);

export const firebaseGoogleConfigured = Boolean(
  firebaseWebConfig.apiKey &&
  firebaseWebConfig.authDomain &&
  firebaseWebConfig.projectId &&
  firebaseWebConfig.appId,
);

export const firebaseWebConfigured = Boolean(
  firebaseExplicitlyEnabled &&
  firebaseGoogleConfigured,
);

export const GOOGLE_REDIRECT_KEY = 'sra_firebase_google_redirect';
