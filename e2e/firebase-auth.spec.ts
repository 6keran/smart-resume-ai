import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const host = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST || '';
const project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '';
const key = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '';
const emulator = `http://${host}`;
const useEmulator = /^(localhost|127\.0\.0\.1):\d+$/.test(host) &&
  project.startsWith('demo-') && process.env.FIREBASE_AUTH_EMULATOR_HOST === host;

test.skip(!useEmulator, 'Requires a loopback Firebase Auth emulator with a demo project.');

test.beforeAll(async ({ request }, testInfo) => {
  testInfo.setTimeout(Math.max(testInfo.timeout, 120000));
  // Compile the session route before the first popup submits a token.
  const response = await request.get('/api/auth/firebase', { timeout: 120000 });
  expect(response.status()).toBe(405);
});

test.beforeEach(async ({ context }) => {
  // The emulator's chooser works without its third-party component styles.
  await context.route('https://unpkg.com/material-components-web@10/**', route => route.abort());
  // Exercise the actual session API without compiling unrelated authenticated pages in development.
  await context.route(/^http:\/\/(?:127\.0\.0\.1|localhost):\d+\/(?:dashboard|onboarding)$/, route =>
    route.request().isNavigationRequest()
      ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Auth redirect fixture</title><script src="/tab-session-init.js"></script>' })
      : route.continue(),
  );
});

type Profile = { id: string; name: string; email: string; role: string; authProvider?: string };

async function readProfile(page: Page): Promise<Profile | null> {
  return page.evaluate(async () => {
    const response = await fetch('/api/auth/me', { cache: 'no-store' });
    return (await response.json()).user;
  });
}

async function seedGoogleFixture(request: APIRequestContext, email: string) {
  const claim = {
    sub: randomUUID(), email, name: 'Google Fixture', email_verified: true,
    picture: 'https://lh3.googleusercontent.com/google-test-fixture',
  };
  const response = await request.post(`${emulator}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${key}`, {
    data: {
      postBody: new URLSearchParams({ providerId: 'google.com', id_token: JSON.stringify(claim) }).toString(),
      requestUri: 'http://127.0.0.1:3100/login',
      returnSecureToken: true,
    },
  });
  expect(response.ok()).toBe(true);
}

async function googlePopup(page: Page, email: string) {
  await page.goto('/login');
  const popupPromise = page.waitForEvent('popup', { timeout: 60000 });
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  const popup = await popupPromise;
  await popup.waitForLoadState('domcontentloaded');
  await popup.getByText(email, { exact: true }).click();
}

test('Google popup creates a user, keeps the session on reload, and signs the same user back in', async ({ page, request }) => {
  const email = `google-${randomUUID()}@example.test`;
  await seedGoogleFixture(request, email);
  await googlePopup(page, email);
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 60000 });
  await expect.poll(() => readProfile(page)).toMatchObject({ email, name: 'Google Fixture', role: 'USER', authProvider: 'google.com' });
  const id = (await readProfile(page))!.id;

  await page.reload();
  await expect.poll(() => readProfile(page)).toMatchObject({ id });
  await page.evaluate(() => fetch('/api/auth/logout', { method: 'POST' }));
  await expect.poll(() => readProfile(page)).toBeNull();

  await googlePopup(page, email);
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 60000 });
  await expect.poll(() => readProfile(page)).toMatchObject({ id, email });
});

test('Google uses full-page sign-in when the browser blocks the popup', async ({ page, request }) => {
  const email = `google-redirect-${randomUUID()}@example.test`;
  await seedGoogleFixture(request, email);
  await page.addInitScript(() => { window.open = () => null; });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await page.waitForURL(/\/emulator\/auth\/handler\?/, { waitUntil: 'domcontentloaded' });
  await page.getByText(email, { exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 60000 });
  await expect.poll(() => readProfile(page)).toMatchObject({ email, authProvider: 'google.com' });
});

test('Firebase email registration requires verification before creating an application session', async ({ page, request }) => {
  const email = `email-${randomUUID()}@example.test`;
  const password = 'Fixture-only-password12';
  await page.goto('/register');
  await page.getByLabel('Full Name', { exact: true }).fill('Email Fixture');
  await page.getByLabel('Email Address', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: /create (my )?account/i }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to sign in' }).click();

  async function signIn() {
    await page.getByLabel('Email Address', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  }

  await signIn();
  await expect(page.getByRole('alert').filter({ hasText: 'Verify your email address' })).toBeVisible();
  await expect.poll(() => readProfile(page)).toBeNull();

  const messages = await request.get(`${emulator}/emulator/v1/projects/${project}/oobCodes`);
  expect(messages.ok()).toBe(true);
  const { oobCodes } = await messages.json() as { oobCodes: Array<{ email: string; requestType: string; oobCode: string }> };
  const verification = oobCodes.find(entry => entry.email === email && entry.requestType === 'VERIFY_EMAIL');
  expect(verification).toBeDefined();
  const confirm = await request.post(`${emulator}/identitytoolkit.googleapis.com/v1/accounts:update?key=${key}`, {
    data: { oobCode: verification!.oobCode },
  });
  expect(confirm.ok()).toBe(true);

  await signIn();
  await expect(page).toHaveURL(/\/onboarding$/, { timeout: 60000 });
  await expect.poll(() => readProfile(page)).toMatchObject({ email, name: 'Email Fixture', authProvider: 'password' });
});
