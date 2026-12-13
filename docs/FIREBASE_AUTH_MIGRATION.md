# Firebase Authentication rollout

Smart Resume AI exchanges a Firebase ID token for its existing PostgreSQL-backed, tab-scoped application session. The user ID, role, profile name, email and owned records continue to come from PostgreSQL. The application session lasts 12 hours in the signed-in tab and survives refresh and navigation. The Admin Portal continues to authenticate against its separate administrator records.

## Configure Firebase and Vercel

1. In Firebase Authentication, enable **Google** and **Email/Password**. Keep **One account per email address** enabled. Register a Firebase web app and add the Vercel deployment hostname to **Authentication → Settings → Authorized domains**.
   Enable email enumeration protection. Set the Firebase password policy to **Require** with a minimum length of 10 so direct email/password registrations follow the application's minimum.
2. Set the variables below in the appropriate Vercel environment. Use the same Firebase project for all settings. The public variables are bundled when Next.js builds, so each change requires a new build.

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase web app API key |
   | `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Vercel app hostname, without a scheme or path |
   | `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Firebase project ID |
   | `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Web app storage bucket from Firebase, if supplied |
   | `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Web app sender ID from Firebase |
   | `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase web app ID |
   | `FIREBASE_CLIENT_EMAIL` | Server-only service account email |
   | `FIREBASE_PRIVATE_KEY` | Server-only service account PEM key. The app accepts real line breaks or escaped `\n` sequences. |

   Use a service account that can read Firebase Authentication users (`firebaseauth.users.get`). The server checks revocation and account status during the token exchange. Keep `ADMIN_SESSION_SECRET` and the existing Neon configuration for the deployment. Rotating the session secret signs out existing users.
3. In the Google OAuth web client for this provider, add `https://<app-hostname>/__/auth/handler` to the authorized redirect URIs. Next.js forwards `/__/auth/*` to the project's Firebase Hosting helper. Using the app hostname allows the full-page sign-in fallback to work in browsers that restrict third-party storage. Use a stable preview hostname and an isolated Firebase project and Neon branch for preview testing.
4. Apply [the additive PostgreSQL migration](../scripts/migrations/20261204_firebase_auth.sql) in one transaction to the target database before deploying this code. It adds three nullable columns and a unique Firebase UID index on `users`. Existing rows and IDs require no backfill. `npm run db:init:postgres` includes it for new local databases.
5. On a Vercel preview, complete a Google popup sign-in, reload the dashboard, and sign out. Repeat with the same Google account and verify the same application profile, then test with popups blocked on mobile. Test a new email registration through its verification link, an existing email/password account with saved data, and the Admin Portal. Deploy to production after preview sign-off and repeat the smoke checks with approved test accounts.

## Existing and new accounts

- Existing email/password users can keep signing in with their Smart Resume AI password. A verified Firebase sign-in that matches one existing email asks for that password once before binding the Firebase UID. Ambiguous matches require support. No role changes occur during linking.
- New Google users get a `USER` record. New Firebase email/password users verify the address before their first application session. Returning users are matched by their Firebase UID. The application refreshes the Google photo on sign-in and preserves the name stored in the application. Support coordinates changes to a linked sign-in email.
- Google-linked accounts use Google for Firebase sign-in. Existing local passwords continue to work. Firebase-only accounts carry a non-authenticating value in `password_hash` so an older release will refuse to register over the account.
- For immediate access removal, deactivate the local account in the Admin Portal. Firebase revocation blocks new token exchanges. Active application sessions use the local account and session records to check access.
- If a provider rollout needs to be paused, keep the additive migration in place. Existing password users can continue using their local credentials. Firebase-only users need Firebase sign-in restored to start new sessions.

## Local verification

For real Google sign-in on localhost, set the web app variables and both Firebase Admin variables in the project's root .env.local, then restart Next.js. Use the client_email and private_key from a service account for the configured Firebase project. Keep the downloaded JSON outside the repository. If the token exchange returns 503, the Next.js development terminal identifies the failing Firebase Admin step and shows the provider error with credentials redacted.

Run `npm run test:firebase-auth` with `TEST_DATABASE_URL` set to a disposable loopback PostgreSQL database. The suite uses synthetic Firebase identities to test the migration and existing session and role behavior.

To run `npm test -- e2e/firebase-auth.spec.ts --project=desktop-1440x900`, start the Firebase Auth emulator with a demo project such as `demo-smart-resume`. Set `NEXT_PUBLIC_FIREBASE_PROJECT_ID` to that demo ID, `NEXT_PUBLIC_FIREBASE_API_KEY` and `NEXT_PUBLIC_FIREBASE_APP_ID` to test values, and `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` to `localhost`. Set both `FIREBASE_AUTH_EMULATOR_HOST` and `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` to the emulator's loopback host and port. The app accepts this configuration in development with demo projects. Vercel requires the real provider configuration.

[Firebase ID token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens) · [Redirect sign-in on non-Firebase hosts](https://firebase.google.com/docs/auth/web/redirect-best-practices) · [Vercel environment variables](https://vercel.com/docs/environment-variables)
