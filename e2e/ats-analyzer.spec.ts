import { expect, test } from './fixtures';

test('ATS heading and paste mode recover from a transient initial script failure', async ({ page }) => {
  const path = '/ats-score';
  const html = await (await page.request.get(path)).text();
  expect(html).toMatch(/<h1\b[^>]*>\s*ATS Resume Score\s*<\/h1>/);
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]*\/_next\/static\/[^"]+\.js[^"]*)"/g)]
    .map(match => new URL(match[1].replaceAll('&amp;', '&'), 'http://localhost').pathname);
  const chunk = scripts.find(src => /\/app\/template[.-]/.test(src)) ?? scripts.at(-1);
  expect(chunk).toBeTruthy();
  let interrupted = false;
  await page.route(url => url.pathname === chunk, async route => {
    interrupted = true;
    await route.abort('connectionreset');
  }, { times: 1 });

  await page.goto(path, { waitUntil: 'commit' });
  await expect.poll(() => interrupted).toBe(true);
  await expect(page.getByRole('heading', { level: 1, name: 'ATS Resume Score' })).toBeVisible();
  await page.getByRole('tab', { name: 'Paste Text', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Paste resume text' })).toBeVisible();
});

test('ATS score page exposes upload and paste analysis modes', async ({ page }) => {
  const response = await page.goto('/ats-score');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: /ATS Resume Score/i })).toBeVisible();
  const pasteTab = page.getByRole('tab', { name: 'Paste Text', exact: true });
  await expect(pasteTab).toBeVisible();
  await expect(pasteTab).toHaveAttribute('aria-selected', 'false');
  await pasteTab.click();
  await expect(pasteTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('textbox', { name: 'Paste resume text' })).toBeVisible();
});

test('resume analyzer route is available to begin analysis without an external AI request', async ({ page }) => {
  const response = await page.goto('/analyzer');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: /resume analyzer|analyze resume/i }).first()).toBeVisible();
});

test('anonymous scans share their quota and a signed-in account has its own allowance', async ({ request, playwright, baseURL }, info) => {
  test.skip(info.project.name !== 'desktop-1440x900', 'The HTTP contract is independent of viewport.');
  const endpoint = '/api/resume/analyze';
  const ingress = { 'x-forwarded-for': '192.0.2.92' };
  const resumeText = `Jordan Lee
Software Engineer | jordan@example.invalid | San Francisco, California
Professional Summary
Software engineer with five years of experience building web applications in TypeScript and PostgreSQL.
Work Experience
Senior Software Engineer | Example Systems | January 2021 - Present
Designed a document search service using PostgreSQL and TypeScript, reducing median retrieval time by 35%.
Implemented automated integration tests for the document import pipeline and improved release reliability.
Software Engineer | Example Software | January 2018 - December 2020
Built accessible React interfaces and maintained continuous integration checks for a team of six engineers.
Education
Bachelor of Science in Computer Science | Example University | 2014 - 2018
Technical Skills
TypeScript, JavaScript, React, Node.js, PostgreSQL, SQL, Git, Docker, automated testing`;
  const first = await request.post(endpoint, { headers: ingress, data: { resumeText } });
  if (process.env.PLAYWRIGHT_USE_PRODUCTION === '1') {
    // The browser fixture has no Turnstile secret.
    expect(first.status()).toBe(503);
  } else {
    await expect(first).toBeOK();
    expect((await first.json()).overallAtsScore).toEqual(expect.any(Number));
    expect(first.headers()['x-ratelimit-remaining']).toBe('4');
    expect(first.headers()['set-cookie']).toContain('sra_visitor_id=');
  }

  const secondGuest = await playwright.request.newContext({ baseURL, extraHTTPHeaders: ingress });
  const member = await playwright.request.newContext({
    baseURL, storageState: process.env.E2E_STORAGE_STATE_PATH,
    extraHTTPHeaders: { ...ingress, 'X-Tab-Id': process.env.PLAYWRIGHT_RUN_ID! },
  });
  try {
    for (let scan = 2; scan <= 5; scan++) {
      const empty = await secondGuest.post(endpoint, { data: {} });
      expect(empty.status()).toBe(process.env.PLAYWRIGHT_USE_PRODUCTION === '1' ? 503 : 422);
    }
    const limited = await secondGuest.post(endpoint, { data: {} });
    expect(limited.status()).toBe(429);
    expect(Number(limited.headers()['retry-after'])).toBeGreaterThan(0);
    expect(limited.headers()['x-ratelimit-remaining']).toBe('0');
    const allowed = await member.post(endpoint, { data: { resumeText } });
    await expect(allowed).toBeOK();
    expect((await allowed.json()).overallAtsScore).toEqual(expect.any(Number));
  } finally {
    await Promise.all([secondGuest.dispose(), member.dispose()]);
  }
});
