import { test, expect, type Page } from '../fixtures/test';
import { dismissCookieConsent } from '../fixtures/test-data';

async function waitForStablePage(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
}

// Skip visual regression tests on CI - snapshots are platform-specific (win32 vs linux)
test.describe('Visual Regression', () => {
  test.skip(!!process.env.CI, 'Visual regression tests are skipped on CI due to platform-specific snapshots');

  test('homepage should match screenshot', async ({ page }) => {
    await page.goto('/');
    await dismissCookieConsent(page);
    await waitForStablePage(page);

    // Take screenshot with tolerance for dynamic content
    await expect(page).toHaveScreenshot('homepage.png', {
      fullPage: true,
      animations: 'disabled',
      maxDiffPixelRatio: 0.05, // Allow up to 5% difference
    });
  });

  test('blog page should match screenshot', async ({ page }) => {
    await page.goto('/blog');
    await dismissCookieConsent(page);
    await waitForStablePage(page);

    await expect(page).toHaveScreenshot('blog.png', {
      fullPage: true,
      animations: 'disabled',
      maxDiffPixelRatio: 0.05,
    });
  });

  test('contact form should match screenshot', async ({ page }) => {
    await page.goto('/contacto');
    await dismissCookieConsent(page);
    await waitForStablePage(page);

    await expect(page).toHaveScreenshot('contact.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.05,
    });
  });

  test('dark mode should match screenshot', async ({ page }) => {
    await page.goto('/');
    await dismissCookieConsent(page);
    await waitForStablePage(page);

    // Toggle dark mode
    const themeToggle = page.getByRole('button', { name: /modo oscuro|dark mode/i });
    if (await themeToggle.isVisible()) {
      await themeToggle.click();
      await expect
        .poll(() => page.locator('html').evaluate((el) => el.classList.contains('dark')))
        .toBe(true);

      await expect(page).toHaveScreenshot('homepage-dark.png', {
        fullPage: true,
        animations: 'disabled',
        maxDiffPixelRatio: 0.05,
      });
    }
  });
});
