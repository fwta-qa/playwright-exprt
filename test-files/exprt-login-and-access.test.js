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
const { test } = require('@playwright/test');
const { CONFIG } = require('../helpers/login-helpers');
const { testCase, recordTestData } = require('../helpers/test-case');
const { loginToExprt } = require('../helpers/exprt-auth');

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
      const exprtPage = await loginToExprt(page);
      recordTestData('Opened', new URL(exprtPage.url()).pathname);
    }
  );
});
