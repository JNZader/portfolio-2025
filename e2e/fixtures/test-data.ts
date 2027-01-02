import { nanoid } from 'nanoid';

/**
 * Generate unique test data
 */
export const testData = {
  // Newsletter
  newsletter: {
    validEmail: () => `test-${nanoid(8)}@example.com`,
    invalidEmail: 'not-an-email',
  },

  // Contact
  contact: {
    name: 'John Doe',
    email: () => `test-${nanoid(8)}@example.com`,
    message: 'This is a test message from E2E tests.',
    longMessage: 'a'.repeat(1001), // More than 1000 chars to trigger error
  },

  // Search
  search: {
    validQuery: 'React',
    noResultsQuery: 'xyzabc123',
  },
};

/**
 * Cookie consent helper - dismisses the cookie banner
 */
export async function dismissCookieConsent(page: import('@playwright/test').Page) {
  const cookieBanner = page.getByRole('region', {
    name: /consentimiento de cookies|cookie consent/i,
  });

  try {
    await cookieBanner.waitFor({ state: 'visible', timeout: 3000 });
    const dismissButton = page.getByRole('button', {
      name: /solo necesarias|essential only/i,
    });
    await dismissButton.click();
    await cookieBanner.waitFor({ state: 'hidden', timeout: 3000 });
  } catch {
    // Cookie banner didn't appear or was already dismissed
  }
}
