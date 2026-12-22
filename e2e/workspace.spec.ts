import { expect, test } from './fixtures';

test('editorial career workspace renders, calibrates keywords, switches tabs, and preserves responsive safety', async ({ page, diagnostics }) => {
  const response = await page.goto('/workspace', { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBe(200);

  // Top shell & left foundation rail
  await expect(page.getByText('Smart Resume AI')).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 1, name: /your resume, calibrated for humans and machines/i })
  ).toBeVisible();
  await expect(page.getByText('01 // SYSTEM STATUS & FOUNDATION')).toBeVisible();
  await expect(page.getByText('02 // ATS COMPLIANCE CHECKLIST')).toBeVisible();
  await expect(page.getByText('Missing 3 industry core competencies')).toBeVisible();
  await expect(page.getByText('X: 0.75"')).toBeVisible();
  await expect(page.getByText('Y: 0.75"')).toBeVisible();

  // Right workbench panel & initial score
  await expect(page.getByText('Elena_Vance_Senior_SE.pdf').first()).toBeVisible();
  await expect(page.getByText('82 / 100').first()).toBeVisible();
  await expect(page.getByText('BEFORE: 64 / 100 • Unparsed')).toBeVisible();
  await expect(page.getByText('AFTER: 82 / 100 • Validated')).toBeVisible();
  await expect(page.getByText('R-01')).toBeVisible();
  await expect(page.getByText('R-04')).toBeVisible();
  await expect(page.getByText('14/20')).toBeVisible();

  // Interactive Hairline Format figure on desktop
  if ((page.viewportSize()?.width ?? 0) >= 768) {
    await expect(
      page.getByLabel('Interactive Hairline Format figure aligning draft resume lines into strict A4 hierarchy')
    ).toBeVisible();
  }

  // Calibrate keywords -> raises score from 82 to 91
  await page.getByRole('button', { name: 'Auto-Calibrate Keywords' }).click();
  await expect(page.getByText('91 / 100').first()).toBeVisible();
  await expect(page.getByText('All 3 industry core competencies calibrated')).toBeVisible();

  // Switch workbench tabs
  await page.getByRole('tab', { name: 'Parse Tree' }).click();
  await expect(page.getByText('DOCUMENT_HEADER')).toBeVisible();

  await page.getByRole('tab', { name: 'Contrast & Accessibility' }).click();
  await expect(page.getByText('Primary Ink on Warm Paper')).toBeVisible();

  await page.getByRole('tab', { name: 'Rule Ledger' }).click();
  await expect(page.getByText('20/20').first()).toBeVisible();

  // Switch back to Score Breakdown and open Export Validated A4 dialog
  await page.getByRole('tab', { name: 'Score Breakdown' }).click();
  await page.getByRole('button', { name: 'Export Validated A4' }).click();
  await expect(page.getByRole('dialog', { name: 'Export Validated A4 Sheet' })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).last().click();

  // Verify no horizontal scroll and no unexpected errors
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  ).toBe(false);
  expect(
    diagnostics.consoleErrors.filter((err) => !err.includes('401 (Unauthorized)'))
  ).toEqual([]);
});
