import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { signInIsolatedTestUser } from './auth-helpers';
import { allFieldsFixture, chronologyFixture } from './chronology-fixture';
import type { ResumeData } from '../src/types/resume';

const artifactDir = path.resolve('scripts/visual-qa/templates/chronology-rail');

async function openResume(page: Page, resumeData: ResumeData) {
  const id = await page.evaluate(async data => {
    const response = await fetch('/api/user/resumes', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resumeData: data, filename: data.title, fileType: 'application/json', clientLastUpdated: data.lastUpdated }) });
    if (!response.ok) throw new Error('Fixture save failed: ' + response.status);
    return (await response.json()).resumeId;
  }, resumeData);
  await page.goto('/builder?resumeId=' + encodeURIComponent(id));
  await expect(page.locator('#resume-a4-document h1')).toHaveText(resumeData.personalInfo.fullName, { ignoreCase: true });
  await page.evaluate(() => document.fonts.ready.then(() => true));
}

test.beforeEach(async ({ page }) => {
  await mkdir(artifactDir, { recursive: true });
  await signInIsolatedTestUser(page);
});

test('Chronology Rail picker, template switching and live previews', async ({ page }) => {
  await openResume(page, chronologyFixture());
  const doc = page.locator('#resume-a4-document');
  const headings = await doc.locator('h2').allTextContents();
  expect(headings).toEqual(['Professional Summary', 'Work Experience', 'Projects', 'Education', 'Skills', 'Certifications']);
  const cols = doc.locator('.chronology-rail-columns > div');
  const sizes = await cols.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().width));
  expect(sizes[0] / sizes[1]).toBeCloseTo(7 / 3, 1);
  await page.locator('#sidebar-step-15').click();
  const card = page.locator('#template-card-chronology-rail');
  await expect(card).toContainText('Designer layout');
  await expect(card).toContainText('2 columns');
  await expect(card.locator('h1')).toHaveText('Morgan Vale');
  await card.screenshot({ path: path.join(artifactDir, 'miniature.png') });
  await page.locator('#btn-select-template-ats-classic').click();
  await expect(doc.locator('.chronology-rail')).toHaveCount(0);
  await page.locator('#btn-preview-template-chronology-rail').click();
  await expect(doc.locator('h2')).toHaveCount(headings.length);
  await expect(doc.getByRole('link', { name: 'atlas.example.invalid' })).toHaveAttribute('href', 'https://atlas.example.invalid');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Fit resume preview to screen' }).click();
  await doc.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.screenshot({ path: path.join(artifactDir, 'mobile-390.png') });

  // Give the real viewport enough space for an unscaled sheet and use its own Fit control.
  await page.setViewportSize({ width: 3000, height: 1600 });
  await page.addStyleTag({ content: '.resume-preview-column {width:900px!important;max-width:none!important} #resume-print-viewport {height:1250px!important;max-height:none!important}' });
  await page.getByRole('button', { name: 'Fit resume preview to screen' }).click();
  await expect.poll(async () => Math.round((await doc.boundingBox())!.width)).toBe(794);
  await doc.screenshot({ path: path.join(artifactDir, 'preview-100.png') });
});

for (const [size, jobs] of [['short', 1], ['medium', 8], ['long', 14], ['all-fields', 1]] as const) {
  test('Builder exports Chronology Rail and Classic PDFs for ' + size, async ({ page }) => {
    await page.addInitScript(() => { window.print = () => { document.documentElement.dataset.printRequested = 'true'; }; });
    const data = size === 'all-fields' ? allFieldsFixture() : chronologyFixture(jobs);
    for (const templateId of ['chronology-rail', 'ats-classic'] as const) {
      await openResume(page, { ...data, id: 'draft-' + templateId + size, templateId });
      await page.locator('#sidebar-step-16').click();
      await page.locator('#btn-download-pdf').click();
      await expect(page.locator('html')).toHaveAttribute('data-print-requested', 'true');
      await page.pdf({ path: path.join(artifactDir, templateId + '-' + size + '.pdf'), preferCSSPageSize: true, printBackground: true });
    }
  });
}
