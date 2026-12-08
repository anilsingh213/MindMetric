const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;

test('landing page loads and exposes the main product journey', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/MindMetric/);
  await expect(page.locator('#landingPage')).toBeVisible();
  await expect(page.getByRole('heading', { name: /understand your mind/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /explore as guest/i })).toBeVisible();
});

test('guest can enter the app and navigate to insights and Game Zone', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /explore as guest/i }).click();
  await expect(page.locator('#landingPage')).toBeHidden();
  await expect(page.locator('#page-home')).toBeVisible();
  await page.locator('[data-page="insights"]').first().click();
  await expect(page.locator('#page-insights')).toHaveClass(/active/);
  await page.locator('[data-page="gamezone"]').first().click();
  await expect(page.locator('#page-gamezone')).toHaveClass(/active/);
});

test('multi-dimensional assessment opens as a guided seven-step flow', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /explore as guest/i }).click();
  await page.locator('[data-page="toolkit"]').first().click();
  await page.locator('[data-open-toolkit-section="detect"]').click();
  await page.locator('[data-tool="assessment"]').click();
  await expect(page.getByRole('dialog', { name: /stress assessment/i })).toBeVisible();
  await expect(page.locator('.mm-assess-progress nav span')).toHaveCount(7);
  await expect(page.locator('.mm-assess-card h2')).toHaveText('Psychological');
  await page.locator('#mmAssessNext').click();
  await expect(page.locator('.mm-assess-card h2')).toHaveText('Emotional');
  await page.locator('#mmAssessBack').click();
  await expect(page.locator('.mm-assess-card h2')).toHaveText('Psychological');
  await page.locator('.mm-assess-close').click();
  await expect(page.locator('#mmMultiAssessment')).toBeHidden();
});

test('landing page has no critical axe accessibility violations', async ({ page }, testInfo) => {
  await page.goto('/');
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  await testInfo.attach('axe-accessibility-report.json', {
    body: Buffer.from(JSON.stringify({
      violations: results.violations.map(item => ({ id:item.id, impact:item.impact, help:item.help, nodes:item.nodes.length })),
      passes: results.passes.length,
      incomplete: results.incomplete.length
    }, null, 2)),
    contentType: 'application/json'
  });
  const critical = results.violations.filter(item => item.impact === 'critical');
  expect(critical, 'Resolve all critical accessibility violations').toEqual([]);
});

test('mobile viewport can reach the landing page without document-level horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const widths = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  expect(widths.content).toBeLessThanOrEqual(widths.viewport + 1);
});

test('guest dashboard has no critical axe accessibility violations', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.getByRole('button', { name: /explore as guest/i }).click();
  await expect(page.locator('#page-home')).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  await testInfo.attach('axe-dashboard-report.json', {
    body: Buffer.from(JSON.stringify({
      violations: results.violations.map(item => ({ id:item.id, impact:item.impact, help:item.help, nodes:item.nodes.length })),
      passes: results.passes.length,
      incomplete: results.incomplete.length
    }, null, 2)),
    contentType: 'application/json'
  });
  const critical = results.violations.filter(item => item.impact === 'critical');
  expect(critical, 'Resolve all critical dashboard accessibility violations').toEqual([]);
});
