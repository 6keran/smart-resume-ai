import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { seedTestUser } from './auth-helpers';

const hub = '/dashboard/certifications';
const library = '/api/user/learning/library';

test.use({ storageState: { cookies: [], origins: [] }, video: 'off' });
test.setTimeout(120_000);

async function register(request: APIRequestContext) {
  const password = 'Fixture-' + randomUUID();
  const tabId = randomUUID();
  const email = randomUUID() + '@example.invalid';
  await seedTestUser('Synthetic learning student', email, password);
  await expect(await request.post('/api/auth/login', { data: { email, password, tabId } })).toBeOK();
  return tabId;
}

async function registerPage(page: Page) {
  const tabId = await register(page.request);
  await page.addInitScript(id => sessionStorage.setItem('sra_tab_id', id), tabId);
  const headers = { 'x-tab-id': tabId };
  await page.setExtraHTTPHeaders(headers);
  return headers;
}

test('certification hub recommends courses and applies topic, fee and level filters immediately', async ({ page }, info) => {
  const tabId = randomUUID();
  const headers = { 'x-tab-id': tabId };
  const login = await page.request.post('/api/auth/login', {
    headers,
    data: { email: process.env.E2E_TEST_EMAIL, password: process.env.E2E_TEST_PASSWORD, tabId },
  });
  expect(login.status()).toBe(200);
  await page.addInitScript(id => sessionStorage.setItem('sra_tab_id', id), tabId);
  await page.setExtraHTTPHeaders(headers);
  const profile = await page.request.put('/api/student/profile', {
    headers,
    data: { targetRole: 'Data Analyst', noFormalDegree: true, preferences: { skillsToDevelop: ['SQL', 'Power BI'] } },
  });
  await expect(profile).toBeOK();
  await page.goto(hub);
  await expect(page.getByRole('heading', { name: 'Certifications & Learning', exact: true })).toBeVisible({ timeout: 60_000 });
  const recommended = page.getByRole('region', { name: 'Recommended For You' });
  await expect(recommended.getByText(/Addresses missing skills?/i).first()).toBeVisible();
  const browse = page.getByRole('region', { name: 'Browse courses and certifications' });
  const filters = browse.getByRole('search', { name: 'Course catalog filters' });
  const price = filters.getByRole('combobox', { name: 'Price' });
  const topic = filters.getByRole('combobox', { name: 'Topic' });
  const difficulty = filters.getByRole('combobox', { name: 'Difficulty' });
  const certificates = filters.getByRole('checkbox', { name: 'Certificates and exams only' });
  await expect(topic.locator('option')).toHaveText([
    'All topics', 'Data Analyst', 'Data Science', 'AI', 'Cloud', 'Cybersecurity',
    'Web Development', 'Software Engineering', 'DevOps', 'Project Management',
  ]);
  await expect(difficulty.locator('option')).toHaveText(['All levels', 'Beginner', 'Intermediate', 'Advanced']);
  await filters.getByRole('searchbox').fill('AWS Certified Cloud Practitioner');
  await topic.selectOption({ label: 'Cloud' });
  await price.selectOption('Paid');
  await certificates.press('Space');
  await expect(certificates).toBeChecked();
  await expect(browse.getByRole('heading', { name: 'AWS Certified Cloud Practitioner', exact: true })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(hub + '$'));
  await price.selectOption('Free');
  await expect(browse.getByText('No courses match these filters.')).toBeVisible();
  await certificates.press('Space');
  await expect(certificates).not.toBeChecked();
  await filters.getByRole('searchbox').fill('Get started with Microsoft data analytics');
  await topic.selectOption({ label: 'Data Analyst' });
  await difficulty.selectOption('Intermediate');
  await expect(browse.getByRole('heading', { name: 'Get started with Microsoft data analytics', exact: true })).toBeVisible();
  await difficulty.selectOption('Advanced');
  await expect(browse.getByText('No courses match these filters.')).toBeVisible();
  await filters.getByRole('button', { name: 'Clear filters' }).click();
  await expect(filters.getByRole('searchbox')).toHaveValue('');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await filters.screenshot({ path: info.outputPath('hub-filters.png') });

  const providers = page.getByRole('region', { name: 'Learning providers' });
  await expect(providers.getByRole('article')).toHaveCount(11);
  const officialSites = [
    ['Microsoft Learn', 'https://learn.microsoft.com/training/'],
    ['Cisco Skills for All', 'https://skillsforall.com'],
    ['IBM SkillsBuild', 'https://skillsbuild.org'],
    ['AWS Skill Builder', 'https://skillbuilder.aws'],
    ['Google Skillshop', 'https://skillshop.withgoogle.com'],
    ['freeCodeCamp', 'https://www.freecodecamp.org'],
    ['Kaggle Learn', 'https://www.kaggle.com/learn'],
    ['SWAYAM', 'https://swayam.gov.in'],
    ['Coursera', 'https://www.coursera.org'],
    ['edX', 'https://www.edx.org'],
    ['Udemy', 'https://www.udemy.com'],
  ];
  await expect(providers.locator('img')).toHaveCount(11);
  // Load the logo assets without scrolling through every card on a small viewport.
  await providers.locator('img').evaluateAll(images => images.forEach(image => {
    if (image instanceof HTMLImageElement) image.loading = 'eager';
  }));
  await expect.poll(() => providers.getByRole('article').evaluateAll(cards => cards.map(card => {
    const anchor = card.querySelector('a');
    const logo = card.querySelector('img');
    return [card.querySelector('h3')?.textContent, anchor?.getAttribute('href'), anchor?.target, anchor?.rel, Boolean(logo?.naturalWidth)];
  }))).toEqual(officialSites.map(([name, href]) => [name, href, '_blank', 'noopener noreferrer', true]));
});

test('saving, completion, wishlist and viewing history persist for the signed-in owner', async ({ page, playwright, baseURL }) => {
  expect((await page.request.get(library)).status()).toBe(401);
  const headers = await registerPage(page);
  await page.goto(hub);
  const browse = page.getByRole('region', { name: 'Browse courses and certifications' });
  const title = 'AI Agents Course';
  await browse.getByRole('searchbox').fill(title);
  const course = browse.getByRole('article').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
  await expect(course.getByRole('link', { name: 'Open at Hugging Face' })).toHaveAttribute(
    'href', 'https://huggingface.co/learn/agents-course/unit0/introduction',
  );
  await course.getByRole('button', { name: 'Save course', exact: true }).click();
  await expect(course.getByRole('button', { name: 'Unsave', exact: true })).toBeVisible();
  await course.getByRole('button', { name: 'Add to wishlist' }).click();
  await expect(course.getByRole('button', { name: 'Remove from wishlist' })).toBeVisible();
  await course.getByText('Mark completed', { exact: true }).click();
  await course.getByLabel('Completion date').fill('2024-02-10');
  await course.getByLabel('I completed this learning activity.').check();
  await course.getByRole('button', { name: 'Record completion' }).click();
  await expect(course.getByText('Completed (self-reported)', { exact: true })).toBeVisible();

  const seen = page.waitForResponse(response => response.url().endsWith('/api/user/learning/activity') &&
    response.request().method() === 'POST' && response.request().postDataJSON()?.action === 'view');
  await course.getByRole('link', { name: title, exact: true }).click();
  expect((await seen).ok()).toBe(true);
  await page.getByRole('navigation', { name: 'Learning', exact: true }).getByRole('link', { name: 'My Learning' }).click();
  const wishlist = page.getByRole('region', { name: 'Wishlist' });
  const history = page.getByRole('region', { name: 'Recently viewed' });
  await expect(wishlist.getByRole('link', { name: title })).toBeVisible();
  await expect(history.getByRole('link', { name: title })).toBeVisible();
  await page.reload();
  await expect(history.getByRole('link', { name: title })).toBeVisible();
  await expect(page.getByText(/Self-reported completion · 2024-02-10/)).toBeVisible();
  const owner = await (await page.request.get(library, {headers})).json();
  expect(owner.activity).toEqual([expect.objectContaining({ title, wishlisted_at: expect.any(String), last_viewed_at: expect.any(String) })]);
  expect(owner.credentials).toEqual([]);

  const other = await playwright.request.newContext({baseURL, storageState: {cookies: [], origins: []}});
  try {
    const tabId = await register(other);
    const result = await other.get(library, {headers: {'x-tab-id': tabId}});
    await expect(result).toBeOK();
    expect(await result.json()).toMatchObject({activity: [], tracking: [], credentials: []});
  } finally {
    await other.dispose();
  }
  await wishlist.getByRole('button', { name: 'Remove from wishlist' }).click();
  await expect(wishlist.getByRole('link', { name: title })).toHaveCount(0);
  await expect(history.getByRole('link', { name: title })).toBeVisible();
});
