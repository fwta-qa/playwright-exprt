// helpers/exprt-auth.js
// The employer's way into EXPRT, as report steps: log in, choose the company, open EXPRT.
// Used by exprt-login-and-access.test.js and exprt-health-check.test.js. Built on login-helpers.js.
const { test, expect } = require('@playwright/test');
const { CONFIG, loginAndNavigate, selectCompany, selectModule } = require('./login-helpers');
const { attachScreenshot } = require('./test-case');
const { isUsableSession } = require('./exprt-session');
const { trackApi } = require('./exprt-settle');
const fs = require('fs');
const path = require('path');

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
    return selectModule(page, CONFIG.moduleName);
  });

  await test.step('Verify the EXPRT applications page opens', async () => {
    await expect(exprtPage).toHaveURL(EXPRT_APPLICATIONS, { timeout: 30000 });
    await exprtPage.waitForLoadState('networkidle').catch(() => {});
    await attachScreenshot(exprtPage, 'EXPRT applications');
  });

  await saveEmployerSession(exprtPage);
  return exprtPage;
}

// ─── Reusing the employer session ────────────────────────────────────────────
// Learned on demo: EXPRT keeps its login in localStorage (ssoauthToken, sansolsauthToken, currentCompany, ...),
// and opening EXPRT with a copy of it in a new browser works without a new login (2 s instead of about 9 s),
// while the first session stays valid. It only saves time: a test that reuses the session never skips
// anything it checks, and if the copy no longer works (expired, or the account logged in somewhere else),
// the test simply logs in again. The file holds login tokens, so it lives in .test-state/ (not in git).
const SESSION_FILE = path.resolve(__dirname, '..', '.test-state', 'employer-session.json');
const SESSION_MAX_AGE_MS = 60 * 60 * 1000;

async function saveEmployerSession(exprtPage) {
  try {
    const state = await exprtPage.context().storageState();
    fs.mkdirSync(path.dirname(SESSION_FILE), { recursive: true });
    const saved = { savedAt: Date.now(), email: CONFIG.email, company: CONFIG.companyName, url: exprtPage.url().split('?')[0], origins: state.origins };
    fs.writeFileSync(SESSION_FILE, JSON.stringify(saved));
  } catch (error) {
    console.log(`ℹ️ Could not save the employer session: ${error.message}`);
  }
}

// The saved session, if it belongs to this account and company and is recent enough.
function readEmployerSession(now = Date.now()) {
  try {
    const saved = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8'));
    return isUsableSession(saved, { email: CONFIG.email, company: CONFIG.companyName, now, maxAgeMs: SESSION_MAX_AGE_MS }) ? saved : null;
  } catch {
    return null;
  }
}

// Opens EXPRT on `page` with the saved session. Returns the page, or null when there is no usable session.
async function openWithSavedSession(page) {
  const saved = readEmployerSession();
  if (!saved) return null;
  const origin = new URL(saved.url).origin;
  const items = (saved.origins.find(o => o.origin === origin) || {}).localStorage || [];
  trackApi(page);
  // localStorage can only be written on a page of the same site: open the site, write it, then open EXPRT.
  await page.goto(`${origin}/favicon.ico`).catch(() => {});
  await page.evaluate(list => { for (const { name, value } of list) localStorage.setItem(name, value); }, items);
  await page.goto(saved.url);
  const listShown = await page.getByText(/^\d+ results?$/).first()
    .waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false);
  if (listShown && EXPRT_APPLICATIONS.test(page.url())) {
    await page.waitForLoadState('networkidle').catch(() => {});
    return page;
  }
  // The copy no longer works: remove it so the login that follows starts clean.
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }).catch(() => {});
  fs.rmSync(SESSION_FILE, { force: true });
  return null;
}

// Opens EXPRT as the employer: with the session an earlier test saved this run when it still works,
// otherwise with a full login (which saves the session for the next test).
async function openExprt(page) {
  const reused = await test.step('Open EXPRT with the employer session from the earlier login', () => openWithSavedSession(page));
  if (reused) {
    test.info().annotations.push({ type: 'Login', description: 'Reused the employer session of an earlier test (no new login).' });
    await attachScreenshot(reused, 'EXPRT applications');
    return reused;
  }
  console.log('ℹ️ No usable saved employer session; logging in.');
  return loginToExprt(page);
}

module.exports = { EXPRT_APPLICATIONS, validateEmployerConfig, loginToExprt, openExprt };
