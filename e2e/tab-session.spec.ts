import pg from 'pg';
import { getDatabaseConnection } from '../src/server/db/connection.mjs';
import { expect, test } from './fixtures';
import { seedTestUser, signInAdminUser } from './auth-helpers';

async function loginUserViaUi(page: import('@playwright/test').Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByRole('textbox', { name: /email/i }).fill(email);
  await page.getByLabel(/password/i).first().fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function getTabId(page: import('@playwright/test').Page): Promise<string> {
  return page.evaluate(() => {
    const fn = (window as unknown as { __sraTabSession?: { getTabId: () => string } }).__sraTabSession?.getTabId;
    return fn ? fn() : sessionStorage.getItem('sra_tab_id') || '';
  });
}

async function fetchMeInTab(
  page: import('@playwright/test').Page,
  url: '/api/auth/me' | '/api/auth/session-check' | '/api/admin/auth/me' | '/api/admin/users'
) {
  await page.waitForFunction(() => window.__sraFetchPatched === true);
  return page.evaluate(async (endpoint) => {
    const res = await fetch(endpoint, { cache: 'no-store' });
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
  }, url);
}

test('user login, client storage hygiene, reload, internal navigation, new tab and close-reopen require login', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'Tab session isolation is viewport independent; run once.');

  // 1. Direct protected URL access without valid session redirects to login
  await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/login\?from=%2Fdashboard/);

  await page.goto('/builder', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/login\?from=%2Fbuilder/);

  // 2. Login establishes tab-scoped session without storing credentials in Web Storage
  const testEmail = process.env.E2E_TEST_EMAIL!;
  const testPassword = process.env.E2E_TEST_PASSWORD!;
  await loginUserViaUi(page, testEmail, testPassword);
  const tab1Id = await getTabId(page);
  expect(tab1Id).toMatch(/^[a-zA-Z0-9_-]{12,64}$/);

  const storageAudit = await page.evaluate(() => {
    const localKeys = Object.keys(localStorage);
    const sessionKeys = Object.keys(sessionStorage);
    const sessionDump = sessionKeys.map((k) => `${k}=${sessionStorage.getItem(k) || ''}`).join('\n');
    const localDump = localKeys.map((k) => `${k}=${localStorage.getItem(k) || ''}`).join('\n');
    return { localKeys, sessionKeys, sessionDump, localDump };
  });
  expect(storageAudit.sessionKeys).toContain('sra_tab_id');
  expect(storageAudit.sessionDump).not.toMatch(/password|sra_user_tab|sra_user_session|Bearer|eyJ/i);
  expect(storageAudit.localDump).not.toMatch(/password|sra_user_tab|sra_user_session|Bearer|eyJ/i);

  // Verify HttpOnly session cookie (no persistent max-age/expires)
  const cookies1 = await context.cookies();
  const userTabCookie = cookies1.find((c) => c.name === `sra_user_tab_${tab1Id}`);
  expect(userTabCookie).toBeDefined();
  expect(userTabCookie?.httpOnly).toBe(true);
  expect(userTabCookie?.sameSite).toBe('Lax');
  expect(userTabCookie?.expires).toBe(-1);

  const me1 = await fetchMeInTab(page, '/api/auth/me');
  expect(me1.status).toBe(200);
  expect(me1.data?.user?.email).toBe(process.env.E2E_TEST_EMAIL?.toLowerCase());

  // 3. Refreshing the page preserves authentication
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/dashboard$/);
  const meAfterReload = await fetchMeInTab(page, '/api/auth/me');
  expect(meAfterReload.status).toBe(200);
  expect(meAfterReload.data?.authenticated).toBe(true);
  await expect(page.getByRole('main')).toBeVisible();

  // 4. Navigating internally preserves authentication
  const builderLink = page.locator('a[href="/builder"]').first();
  if (await builderLink.isVisible()) {
    await builderLink.click();
  } else {
    await page.goto('/builder', { waitUntil: 'domcontentloaded' });
  }
  await expect(page).toHaveURL(/\/builder$/);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/builder$/);
  const meOnBuilder = await fetchMeInTab(page, '/api/auth/me');
  expect(meOnBuilder.status).toBe(200);

  // 5. Opening a new tab while authenticated requires login in that new tab (independent tab session)
  const newTabWhileOpen = await context.newPage();
  await newTabWhileOpen.goto('/dashboard', { waitUntil: 'domcontentloaded' });
  await expect(newTabWhileOpen).toHaveURL(/\/login\?from=%2Fdashboard/);
  const meNewTab = await fetchMeInTab(newTabWhileOpen, '/api/auth/me');
  expect(meNewTab.status).toBe(200);
  expect(meNewTab.data?.authenticated).toBe(false);
  expect((await fetchMeInTab(newTabWhileOpen, '/api/auth/session-check')).status).toBe(401);
  await newTabWhileOpen.close();

  // Original tab remains authenticated
  expect((await fetchMeInTab(page, '/api/auth/me')).status).toBe(200);

  // 6. Simulating close & reopen of a logged-in tab: close Tab A, open fresh Tab B -> requires login
  const closableTab = await context.newPage();
  await loginUserViaUi(closableTab, testEmail, testPassword);
  const closableTabId = await getTabId(closableTab);
  expect(closableTabId).not.toBe(tab1Id);
  await closableTab.close();

  const reopenedTab = await context.newPage();
  await reopenedTab.goto('/dashboard', { waitUntil: 'domcontentloaded' });
  await expect(reopenedTab).toHaveURL(/\/login\?from=%2Fdashboard/);
  await reopenedTab.close();
});

test('a stalled tab check returns to sign-in without showing the dashboard', async ({ browser, baseURL, viewport, isMobile, hasTouch }) => {
  const context = await browser.newContext({ baseURL, viewport, isMobile, hasTouch, storageState: process.env.E2E_STORAGE_STATE_PATH });
  const fresh = await context.newPage();
  try {
    // Simulate a tab whose stored ID no longer has a matching session.
    await fresh.addInitScript(() => sessionStorage.setItem('sra_tab_id', 'unmatched_fixture_tab'));
    let release!: () => void;
    const stalled = new Promise<void>(resolve => { release = resolve; });
    await fresh.route('**/api/auth/session-check', async route => {
      await stalled;
      await route.abort().catch(() => {});
    });
    try {
      await fresh.goto('/dashboard?view=recent', { waitUntil: 'commit' });
      await expect(fresh.getByText('Verifying tab session…')).toBeVisible();
      await expect(fresh.getByRole('main')).toHaveCount(0);
      await expect(fresh).toHaveURL(url => url.pathname === '/login' && url.searchParams.get('from') === '/dashboard?view=recent');
    } finally {
      release();
    }
  } finally {
    await context.close();
  }
});

test('simultaneous independent multi-tab sessions for User A, User B, and Admin preserve boundaries and isolate logout/close', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'Tab session isolation is viewport independent; run once.');

  // Tab 1 (fixture page): User A
  const testEmail = process.env.E2E_TEST_EMAIL!;
  const testPassword = process.env.E2E_TEST_PASSWORD!;
  await loginUserViaUi(page, testEmail, testPassword);
  const tabAId = await getTabId(page);
  const userAEmail = testEmail.toLowerCase();

  // Register a second distinct user (User B)
  const userBEmail = `e2e-tab-b-${Date.now()}@example.invalid`;
  const userBPassword = 'TabUserBPass!2026';
  await seedTestUser('Tab B User', userBEmail, userBPassword);

  // Tab 2: Sign in User B via UI in the SAME browser context
  const tabB = await context.newPage();
  await tabB.goto('/login');
  await tabB.getByRole('textbox', { name: /email/i }).fill(userBEmail);
  await tabB.getByLabel(/password/i).first().fill(userBPassword);
  await tabB.getByRole('button', { name: 'Sign In' }).click();
  await expect(tabB).toHaveURL(/\/dashboard$/);
  const tabBId = await getTabId(tabB);
  expect(tabBId).not.toBe(tabAId);

  // Tab 3: Sign in Admin via UI in the SAME browser context
  const tabAdmin = await context.newPage();
  await signInAdminUser(tabAdmin);
  const tabAdminId = await getTabId(tabAdmin);
  expect(tabAdminId).not.toBe(tabAId);
  expect(tabAdminId).not.toBe(tabBId);

  // Verify independent identities simultaneously
  const meA = await fetchMeInTab(page, '/api/auth/me');
  const meB = await fetchMeInTab(tabB, '/api/auth/me');
  const meAdmin = await fetchMeInTab(tabAdmin, '/api/admin/auth/me');
  expect(meA.status).toBe(200);
  expect(meA.data?.user?.email).toBe(userAEmail);
  expect(meB.status).toBe(200);
  expect(meB.data?.user?.email).toBe(userBEmail);
  expect(meAdmin.status).toBe(200);
  expect(meAdmin.data?.admin?.role).toBe('ADMIN');

  // Verify authorization separation: User A tab cannot access admin routes or APIs
  const userOnAdminApi = await fetchMeInTab(page, '/api/admin/users');
  expect(userOnAdminApi.status).toBe(401);
  await page.goto('/admin/dashboard', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/admin\/login/);
  // User A still valid on user dashboard
  await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/dashboard$/);

  // Verify Admin cookie is HttpOnly session cookie
  const adminCookie = (await context.cookies()).find((c) => c.name === `sra_admin_tab_${tabAdminId}`);
  expect(adminCookie).toBeDefined();
  expect(adminCookie?.httpOnly).toBe(true);
  expect(adminCookie?.expires).toBe(-1);

  // Close User A's twin tab or log out Tab B -> Tab A and Tab Admin stay logged in!
  await tabB.getByRole('button', { name: 'Sign Out' }).first().click();
  await expect(tabB).toHaveURL(/\/login$/);
  expect((await fetchMeInTab(tabB, '/api/auth/session-check')).status).toBe(401);
  expect((await fetchMeInTab(tabB, '/api/auth/me')).data?.authenticated).toBe(false);

  // Confirm Tab B's cookie was cleared and tab ID rotated
  const tabBAfterLogoutId = await getTabId(tabB);
  expect(tabBAfterLogoutId).not.toBe(tabBId);
  expect((await context.cookies()).find((c) => c.name === `sra_user_tab_${tabBId}`)).toBeUndefined();

  // Tab A and Tab Admin must remain authenticated after reload
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/dashboard$/);
  expect((await fetchMeInTab(page, '/api/auth/me')).data?.user?.email).toBe(userAEmail);

  await tabAdmin.reload({ waitUntil: 'domcontentloaded' });
  await expect(tabAdmin).toHaveURL(/\/admin\/dashboard$/);
  expect((await fetchMeInTab(tabAdmin, '/api/admin/auth/me')).status).toBe(200);

  await tabB.close();
  await tabAdmin.close();
});

test('logout + browser back/forward never expose user or admin protected pages', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'Tab session isolation is viewport independent; run once.');

  // User login -> internal navigation -> logout -> back/forward
  await loginUserViaUi(page, process.env.E2E_TEST_EMAIL!, process.env.E2E_TEST_PASSWORD!);
  await page.goto('/dashboard/resumes', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/dashboard\/resumes$/);

  await page.getByRole('button', { name: 'Sign Out' }).first().click();
  await expect(page).toHaveURL(/\/login$/);

  await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
  await expect(page).toHaveURL(/\/login/);
  expect((await fetchMeInTab(page, '/api/auth/session-check')).status).toBe(401);
  expect((await fetchMeInTab(page, '/api/auth/me')).data?.authenticated).toBe(false);

  await page.goForward({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
  await expect(page).toHaveURL(/\/login/);

  // Admin login -> direct protected check in another tab -> admin logout -> back protection
  const freshAdminBlocked = await context.newPage();
  await freshAdminBlocked.goto('/admin/users', { waitUntil: 'domcontentloaded' });
  await expect(freshAdminBlocked).toHaveURL(/\/admin\/login\?from=%2Fadmin%2Fusers/);
  await freshAdminBlocked.close();

  const adminTab = await context.newPage();
  await signInAdminUser(adminTab);
  await adminTab.goto('/admin/users', { waitUntil: 'domcontentloaded' });
  await expect(adminTab).toHaveURL(/\/admin\/users$/);

  await adminTab.getByRole('button', { name: 'Sign Out' }).first().click();
  await expect(adminTab).toHaveURL(url => url.pathname === '/admin/login');
  expect((await fetchMeInTab(adminTab, '/api/admin/auth/me')).status).toBe(401);

  await adminTab.goBack({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
  await expect(adminTab).toHaveURL(/\/admin\/login/);
  await adminTab.close();
});

test('expired session redirects to login on navigation, reload, and browser back', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'Tab session isolation is viewport independent; run once.');

  expect(process.env.TEST_DATABASE_SCHEMA).toBeTruthy();

  await loginUserViaUi(page, process.env.E2E_TEST_EMAIL!, process.env.E2E_TEST_PASSWORD!);
  const tabId = await getTabId(page);
  expect((await fetchMeInTab(page, '/api/auth/me')).status).toBe(200);

  // Navigate to public route so history has /dashboard -> /
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  // Expire this tab's session directly in auth_sessions
  const db = new pg.Client(getDatabaseConnection());
  try {
    await db.connect();
    const expiredIso = new Date(Date.now() - 60_000).toISOString();
    const res = await db.query('UPDATE auth_sessions SET expires_at = $1 WHERE tab_id = $2', [expiredIso, tabId]);
    expect(res.rowCount).toBeGreaterThanOrEqual(1);
  } finally {
    await db.end();
  }

  // Pressing Back to /dashboard must not expose protected content; must redirect to /login
  await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
  await expect(page).toHaveURL(/\/login/);
  expect((await fetchMeInTab(page, '/api/auth/session-check')).status).toBe(401);
  expect((await fetchMeInTab(page, '/api/auth/me')).data?.authenticated).toBe(false);
});
