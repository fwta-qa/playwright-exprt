// exprt-login-and-access.test.js
// Feature: SSO login and access to the EXPRT module.
//   @smoke    happy path: log in with the OTP, choose the company, and open EXPRT
//
// Same as HAVEN's login test, with one extra step: an EXPRT employer account belongs to a company,
// so after login the employer picks the company (COMPANY_NAME) before the EXPRT tile appears.
// Read-only: it changes nothing on the site.
//
// Only the path into EXPRT is tested here. Checks of the SSO login page itself
// (bad email, wrong OTP, throttle) belong to the SSO module's tests.
const { test, expect } = require('@playwright/test');
const { CONFIG, loginAndNavigate, selectCompany, selectModule, getLatestOpenPage } = require('../helpers/login-helpers');
const { testCase, recordTestData, attachScreenshot } = require('../helpers/test-case');

// The EXPRT applications page: /sansols/expat/applications/ on demo, /expat/applications/ on dev.
const EXPRT_APPLICATIONS = /\/expat\/applications\//;

// ─── HAPPY PATH ──────────────────────────────────────────────────────────────
test.describe('SSO login and EXPRT access', () => {
  test(
    'TC-EXPRT-001: Verify able to log in with OTP, choose the company and open EXPRT',
    testCase({
      tag: ['@login', '@smoke'],
      data: `Registered employer account; ${CONFIG.decoyOtpEnabled ? `OTP ${CONFIG.decoyOtpCode}` : 'OTP from Gmail'}; company ${CONFIG.companyName || '(COMPANY_NAME not set)'}`,
      actions: [
        'Open the SSO login page.',
        'Enter the email and click Request OTP.',
        'Enter the OTP and click Login.',
        'Choose the company.',
        `Click ${CONFIG.moduleName} on the dashboard.`,
      ],
      expected: 'The company list shows the company; after choosing it the dashboard shows EXPRT; EXPRT opens on its applications page',
    }),
    async ({ page }) => {
      test.setTimeout(120000);
      expect(CONFIG.email, 'GMAIL_ADDRESS is not set in .env').toBeTruthy();
      expect(CONFIG.companyName, 'COMPANY_NAME is not set in .env: an EXPRT employer must choose a company').toBeTruthy();

      await test.step('Log in with the email and OTP', async () => {
        await loginAndNavigate(page);
        await expect(page, 'Login did not leave the SSO login page').not.toHaveURL(/\/sso\/login\/?(\?|$)/, { timeout: 20000 });
      });

      await test.step(`Choose the company "${CONFIG.companyName}"`, async () => {
        await expect(page.getByText(CONFIG.companyName, { exact: false }).first(), 'The company is not in the list').toBeVisible({ timeout: 20000 });
        await attachScreenshot(page, 'Company list');
        await selectCompany(page, CONFIG.companyName);
      });

      await test.step(`Verify the dashboard shows ${CONFIG.moduleName}`, async () => {
        const tile = page.locator('button, [role="button"], a').filter({ hasText: CONFIG.moduleName }).first();
        await expect(tile, `No ${CONFIG.moduleName} tile after choosing the company`).toBeVisible({ timeout: 20000 });
        await attachScreenshot(page, 'Dashboard');
      });

      const exprtPage = await test.step(`Click ${CONFIG.moduleName}`, async () => {
        await selectModule(page, CONFIG.moduleName);
        return getLatestOpenPage(page, 'EMPLOYER');
      });

      await test.step('Verify the EXPRT applications page opens', async () => {
        await expect(exprtPage).toHaveURL(EXPRT_APPLICATIONS, { timeout: 30000 });
        await exprtPage.waitForLoadState('networkidle').catch(() => {});
        recordTestData('Opened', new URL(exprtPage.url()).pathname);
        await attachScreenshot(exprtPage, 'EXPRT applications');
      });
    }
  );
});
