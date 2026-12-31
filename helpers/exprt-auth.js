// helpers/exprt-auth.js
// The employer's way into EXPRT, as report steps: log in, choose the company, open EXPRT.
// Used by exprt-login-and-access.test.js and exprt-health-check.test.js. Built on login-helpers.js.
const { test, expect } = require('@playwright/test');
const { CONFIG, loginAndNavigate, selectCompany, selectModule, getLatestOpenPage } = require('./login-helpers');
const { attachScreenshot } = require('./test-case');

// The EXPRT applications page: /sansols/expat/applications/ on demo, /expat/applications/ on dev.
const EXPRT_APPLICATIONS = /\/expat\/applications\/?(\?|$)/;

// Fails straight away, with a clear message, when the settings the employer login needs are missing.
function validateEmployerConfig() {
  expect(CONFIG.email, 'GMAIL_ADDRESS is not set in .env').toBeTruthy();
  expect(CONFIG.companyName, 'COMPANY_NAME is not set in .env: an EXPRT employer must choose a company').toBeTruthy();
}

// Logs in as the employer and opens EXPRT. Returns the EXPRT page (a new tab).
async function loginToExprt(page) {
  validateEmployerConfig();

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
    await attachScreenshot(exprtPage, 'EXPRT applications');
  });

  return exprtPage;
}

module.exports = { EXPRT_APPLICATIONS, validateEmployerConfig, loginToExprt };
