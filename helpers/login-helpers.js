// helpers/login-helpers.js
// Shared login helpers for all test files
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const { google } = require('googleapis');
const { trackApi } = require('./exprt-settle');

// ─── CONFIG ──────────────────────────────────────────────────────────────────
function parseBoolean(value) {
  if (value === undefined || value === null) return false;
  return ['1', 'true', 'yes', 'y', 'on'].includes(String(value).trim().toLowerCase());
}

const CONFIG = {
  url: process.env.SSO_URL || 'https://demo.aliance.club/sso/login/',
  email: process.env.GMAIL_ADDRESS || '',
  companyName: (process.env.COMPANY_NAME || '').trim(),
  moduleName: (process.env.MODULE_NAME || 'EXPRT').trim(),
  moduleNameAdminJS: (process.env.MODULE_NAME_ADMIN || 'EXPRT').trim(),
  decoyOtpEnabled: parseBoolean(process.env.DECOY_OTP),
  decoyOtpCode: (process.env.DECOY_OTP_CODE || '122222').trim(),
  use2FA: parseBoolean(process.env.USE_2FA),
  // Folder with the files the tests upload (photo, passport, certificates, ...). Empty = exprt-testfile/ in this
  // project. The tests take every upload from the folder of pdfUploadPath, so it points at a file in that folder.
  uploadDir: (process.env.UPLOAD_DIR || '').trim() || path.resolve(__dirname, '..', 'exprt-testfile'),
  get pdfUploadPath() { return path.join(this.uploadDir, 'radio-ad.pdf'); },
  // What to test (new or renew, pass type, workers, ...) is in test-files/data/exprt-scenarios.js, not here.
  elementTimeout: 15000,
  // Multiplies every waitFor()/timeout budget across the suite. On a slow
  // or flaky connection, the fixed 5-10s timeouts scattered through the
  // form-fill logic can trip well before the page has actually finished
  // loading — bump this (e.g. SLOW_NETWORK=2) rather than editing timeouts
  // individually. Defaults to 1 (no change) for a normal connection.
  networkTimeoutMultiplier: Math.max(1, parseFloat(process.env.SLOW_NETWORK || '1') || 1),
};

// Scales a millisecond timeout by CONFIG.networkTimeoutMultiplier. Use this
// wherever a fixed waitFor()/timeout value risks being too tight on a slow
// connection, instead of hardcoding the number directly.
function scaledTimeout(ms) {
  return Math.round(ms * CONFIG.networkTimeoutMultiplier);
}

// Paths for Gmail credentials/token
const TOKEN_PATH = path.resolve(__dirname, '..', 'token.json');
const CREDENTIALS_PATH = path.resolve(__dirname, '..', 'credentials.json');

// ─── HELPERS ──────────────────────────────────────────────────────────────────

/**
 * Retrieve the latest OTP from Gmail
 */
async function getOtpFromGmail() {
  console.log('📬 Checking Gmail for OTP...');
  if (!fs.existsSync(CREDENTIALS_PATH) || !fs.existsSync(TOKEN_PATH)) {
    throw new Error('Gmail credentials.json or token.json not found. Run "node gmail-auth.js" first.');
  }

  const credentials = JSON.parse(fs.readFileSync(CREDENTIALS_PATH));
  const { client_secret, client_id, redirect_uris } = credentials.installed;
  const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);
  oAuth2Client.setCredentials(JSON.parse(fs.readFileSync(TOKEN_PATH)));

  const gmail = google.gmail({ version: 'v1', auth: oAuth2Client });

  // Poll for the latest email with a timeout of 60 seconds
  const startTime = Date.now();
  const timeout = 60000;

  while (Date.now() - startTime < timeout) {
    try {
      const res = await gmail.users.messages.list({
        userId: 'me',
        maxResults: 1,
      });

      const messages = res.data.messages || [];
      if (messages.length > 0) {
        const detail = await gmail.users.messages.get({
          userId: 'me',
          id: messages[0].id,
          format: 'full',
        });

        const internalDate = parseInt(detail.data.internalDate, 10);
        // Make sure the email arrived recently (within the last 2 minutes)
        if (Date.now() - internalDate < 120000) {
          let body = '';
          function extractBody(parts) {
            for (const part of parts) {
              if (part.parts) extractBody(part.parts);
              if (part.mimeType === 'text/plain' || part.mimeType === 'text/html') {
                body += Buffer.from(part.body?.data || '', 'base64').toString('utf-8');
              }
            }
          }
          const parts = detail.data.payload.parts || [detail.data.payload];
          extractBody(parts);

          const plainText = body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

          // Look for 6 digit OTP code
          const match = plainText.match(/\b(\d{6})\b/);
          if (match) {
            console.log(`🔑 Retrieved OTP from Gmail: ${match[1]}`);
            return match[1];
          }
        }
      }
    } catch (err) {
      console.warn('⚠️ Error polling Gmail:', err.message);
    }

    // Wait 5 seconds before checking again
    await new Promise(resolve => setTimeout(resolve, 5000));
  }

  throw new Error('Timed out waiting for OTP from Gmail.');
}

/**
 * Robust helper to find elements in frames using a candidate array
 */
async function findElementInFrames(page, getCandidatesFn, timeoutMs = CONFIG.elementTimeout) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    // Check main frame and subframes
    const contexts = [page, ...page.frames().filter(f => f !== page.mainFrame())];

    for (const ctx of contexts) {
      const candidates = getCandidatesFn(ctx);
      for (const candidate of candidates) {
        try {
          const first = candidate.first();
          if (await first.isVisible({ timeout: 200 })) {
            return first;
          }
        } catch { }
      }
    }
    await page.waitForTimeout(250);
  }
  return null;
}

/**
 * Find email input field
 */
async function findEmailField(page) {
  const el = await findElementInFrames(page, (ctx) => [
    ctx.locator('#email'),
    ctx.getByLabel(/email/i),
    ctx.getByRole('textbox', { name: /email/i }),
    ctx.locator('input[type="email"]'),
    ctx.locator('input[name="email" i]'),
    ctx.locator('input[placeholder*="email" i]'),
  ]);
  if (el) return el;
  throw new Error(`Email input field not found`);
}

/**
 * Find and click the "Send OTP" or "Request OTP" button
 */
async function findSendOtpButton(page) {
  const el = await findElementInFrames(page, (ctx) => [
    ctx.locator('button:has-text("Request OTP")'),
    ctx.locator('button:has-text("Send OTP")'),
    ctx.locator('button:has-text("Send")'),
    ctx.locator('button:has-text("Get OTP")'),
  ]);
  if (el) return el;
  throw new Error(`Send OTP button not found`);
}

// The OTP boxes on the SSO login page (one box, or six).
const OTP_INPUTS = 'input[autocomplete="one-time-code"], input[name*="otp" i], input[id*="otp" i], input[inputmode="numeric"], input[type="text"]';

/**
 * Fill OTP code. Supports single input field or 6 individual textboxes.
 */
async function fillOtpCode(page, otp) {
  console.log(`✍️ Filling OTP code: ${otp}`);

  // Determine the correct context (main frame or iframe)
  let targetContext = page;
  let otpInputsLocator = OTP_INPUTS;
  const shown = (locator, timeout) => locator.first().waitFor({ state: 'visible', timeout }).then(() => true, () => false);

  // Wait for the OTP boxes to appear after Request OTP (isVisible() would not wait: it ignores its timeout).
  let inputs = page.locator(otpInputsLocator);
  // With USE_2FA the boxes only appear after "Login Via 2FA Code", so look only briefly before clicking it.
  let isVisible = await shown(inputs, scaledTimeout(CONFIG.use2FA ? 3000 : 10000));

  if (!isVisible) {
    // Only attempt 2FA button click if explicitly enabled via USE_2FA=true in .env
    if (CONFIG.use2FA) {
      const twoFaButton = await findElementInFrames(page, (ctx) => [
        ctx.getByRole('button', { name: /Login Via 2FA Code/i }),
        ctx.locator('button:has-text("Login Via 2FA Code")'),
      ], 5000);

      if (twoFaButton) {
        console.log('👆 Opening 2FA login fields');
        await twoFaButton.click();
        inputs = page.locator(otpInputsLocator);
        isVisible = await shown(inputs, scaledTimeout(5000));
      }
    }

    if (!isVisible) {
      for (const frame of page.frames()) {
        if (frame === page.mainFrame()) continue;
        const frameInputs = frame.locator(otpInputsLocator);
        if (await frameInputs.first().isVisible().catch(() => false)) {
          targetContext = frame;
          inputs = frameInputs;
          break;
        }
      }
    }
  }

  const count = await inputs.count();
  console.log(`ℹ️ Found ${count} OTP input fields in target context`);

  if (count === 1) {
    await inputs.first().focus();
    await inputs.first().pressSequentially(otp, { delay: 100 });
  } else if (count > 1) {
    // Fill digit by digit using pressSequentially to trigger front-end logic properly
    for (let i = 0; i < Math.min(count, otp.length); i++) {
      const digit = otp[i];
      await inputs.nth(i).focus();
      await inputs.nth(i).pressSequentially(digit, { delay: 50 });
    }
  } else {
    throw new Error('No OTP input fields found to fill');
  }
}

/**
 * Find and click the "Login" or "Verify" button
 */
async function findLoginButton(page) {
  const el = await findElementInFrames(page, (ctx) => [
    ctx.locator('button:has-text("Login")'),
    ctx.locator('button:has-text("Verify")'),
    ctx.locator('button:has-text("Submit")'),
    ctx.locator('button:has-text("Confirm")'),
  ]);
  if (el) return el;
  throw new Error(`Login button not found`);
}

/**
 * Login to the portal using email and OTP
 */
async function loginAndNavigate(page) {
  await ssoLogin(page, CONFIG.email, '');
}

const SSO_LOGIN_PAGE = /\/sso\/login\/?(\?|#|$)/;
const SSO_THROTTLED = /too many requests/i;
const THROTTLE_RETRY_WAIT_MS = 65000;

// Adds a note to the report when called inside a test (the helpers are also used outside tests).
function note(type, description) {
  try {
    require('@playwright/test').test.info().annotations.push({ type, description });
  } catch { /* not inside a test */ }
}

// One attempt: email, Request OTP, OTP, Login. Resolves 'ok' when the SSO leaves the login page,
// 'throttled' on "Too many requests", 'bounced' when it is still on the login page after 20 s.
async function ssoLoginOnce(page, email, label) {
  console.log(`\n📍 ${label}Opening: ${CONFIG.url}`);
  // networkidle: a click on Request OTP before the page has finished loading is sometimes ignored.
  await page.goto(CONFIG.url, { waitUntil: 'networkidle' });

  console.log(`🔑 ${label}Logging in with email: ${email}`);
  const emailField = await findEmailField(page);
  await emailField.fill(email);

  // Click Request OTP until the OTP boxes appear (seen on demo and in HAVEN: the first click is sometimes
  // ignored). With USE_2FA the boxes only appear after another button, so fillOtpCode handles that case.
  const sendButton = await findSendOtpButton(page);
  const otpBoxes = page.locator(OTP_INPUTS).first();
  for (let attempt = 1; ; attempt++) {
    await sendButton.click();
    if (CONFIG.use2FA) break;
    const shown = await otpBoxes.waitFor({ state: 'visible', timeout: scaledTimeout(7000) }).then(() => true, () => false);
    if (shown) break;
    if (await page.getByText(SSO_THROTTLED).first().isVisible().catch(() => false)) return 'throttled';
    if (attempt >= 3) throw new Error(`The OTP boxes did not appear for ${email} after clicking Request OTP 3 times`);
    console.log(`⚠️ ${label}OTP boxes not shown; clicking Request OTP again (attempt ${attempt + 1} of 3)`);
    note('Request OTP retried', `${email}: attempt ${attempt + 1}`);
  }
  console.log(`✅ ${label}OTP request sent`);

  const otp = CONFIG.decoyOtpEnabled ? CONFIG.decoyOtpCode : await getOtpFromGmail();
  await fillOtpCode(page, otp);

  const loginButton = await findLoginButton(page);
  await loginButton.click();
  console.log(`✅ ${label}Login submitted`);

  const timeout = scaledTimeout(20000);
  const result = await Promise.race([
    page.waitForURL(url => !SSO_LOGIN_PAGE.test(new URL(url).pathname + new URL(url).search), { timeout }).then(() => 'ok', () => 'bounced'),
    page.getByText(SSO_THROTTLED).first().waitFor({ state: 'visible', timeout }).then(() => 'throttled', () => 'bounced'),
  ]);
  if (result === 'ok') await page.waitForLoadState('networkidle', { timeout: scaledTimeout(15000) }).catch(() => { });
  return result;
}

// Logs in through the SSO with the fixed or Gmail OTP and waits for the page after login
// (the company list for an employer, the module tiles for an officer). Learned on HAVEN, same SSO:
//  - after Login the SSO sometimes shows a fresh login page instead: log in again, up to 2 more times;
//  - "Too many requests" (the SSO throttle): wait about a minute and log in once more.
async function ssoLogin(page, email, label = '') {
  let bounces = 0;
  let throttles = 0;
  for (;;) {
    const result = await ssoLoginOnce(page, email, label);
    if (result === 'ok') return;
    if (result === 'bounced' && bounces < 2) {
      bounces++;
      console.log(`⚠️ ${label}Still on the SSO login page after Login; logging in again (retry ${bounces} of 2)`);
      note('SSO login retried', `${email}: still on the login page after Login (retry ${bounces})`);
      await page.waitForTimeout(3000);
      continue;
    }
    if (result === 'throttled' && throttles < 1) {
      throttles++;
      console.log(`⚠️ ${label}SSO throttle ("Too many requests"); waiting ${THROTTLE_RETRY_WAIT_MS / 1000}s and logging in again`);
      note('SSO throttle', `${email}: hit once; waited and logged in again`);
      try {
        const info = require('@playwright/test').test.info();
        info.setTimeout(info.timeout + THROTTLE_RETRY_WAIT_MS);
      } catch { /* not inside a test */ }
      await page.waitForTimeout(THROTTLE_RETRY_WAIT_MS);
      continue;
    }
    throw new Error(result === 'throttled'
      ? `SSO throttle ("Too many requests") for ${email}, also after waiting ${THROTTLE_RETRY_WAIT_MS / 1000}s`
      : `Login for ${email} stayed on the SSO login page (${page.url()}) after ${bounces + 1} attempts`);
  }
}

/**
 * Select a company by name
 */
async function selectCompany(page, companyName) {
  console.log(`🏢 Selecting company: "${companyName}"`);
  const companyCard = page.locator(`text=${companyName}`).first();
  await companyCard.waitFor({ state: 'visible', timeout: 10000 });
  await companyCard.click();
  // The caller then waits for the module tile itself (selectModule waits until it is visible).
  await page.waitForLoadState('networkidle', { timeout: scaledTimeout(15000) }).catch(() => { });
  console.log(`✅ Company "${companyName}" selected`);
}

/**
 * Select a module by name
 */
async function selectModule(page, moduleName) {
  console.log(`📦 Selecting module: "${moduleName}"`);

  const moduleBtn = page.locator('button, [role="button"], a')
    .filter({ hasText: moduleName })
    .first();

  await moduleBtn.waitFor({ state: 'visible', timeout: 15000 });
  await moduleBtn.scrollIntoViewIfNeeded();

  // A module tile opens the module either in a NEW TAB (EXPRT, eVDR) or in the same tab. The old code only
  // waited for the same tab to navigate, so for a new tab it always sat out its full 15 s timeout.
  // Wait for whichever happens first, then for the module page to finish its SSO redirects.
  const startUrl = page.url();
  const newTab = page.context().waitForEvent('page', { timeout: scaledTimeout(30000) }).catch(() => null);
  const sameTab = page.waitForURL(url => url.toString() !== startUrl, { timeout: scaledTimeout(30000) }).then(() => page, () => null);
  await moduleBtn.click();
  const modulePage = (await Promise.race([newTab, sameTab])) || page;
  trackApi(modulePage);
  await waitForModulePage(modulePage);

  console.log(`✅ Module "${moduleName}" opened: ${modulePage.url()}`);
  return modulePage;
}

// The module page has settled: past about:blank and the SSO hand-over, and its requests have finished.
async function waitForModulePage(modulePage) {
  await modulePage.waitForURL(url => /^https?:/.test(url.toString()) && !/\/sso\//.test(url.toString()), { timeout: scaledTimeout(30000) }).catch(() => { });
  await modulePage.waitForLoadState('networkidle', { timeout: scaledTimeout(15000) }).catch(() => { });
}

/**
 * Return the most recent open page in the current context.
 */
async function getLatestOpenPage(page, label, { settle = 1500 } = {}) {
  if (settle) await page.waitForTimeout(settle);
  const openPages = page.context().pages().filter(currentPage => !currentPage.isClosed());
  const latestPage = openPages[openPages.length - 1] || page;

  await latestPage.waitForLoadState('domcontentloaded').catch(() => { });
  console.log(`📍 [${label}] Open page: ${latestPage.url()}`);
  return latestPage;
}

/**
 * Full login flow: login → select company → select module
 */
async function fullLoginFlow(page) {
  await loginAndNavigate(page);

  if (CONFIG.companyName) {
    await selectCompany(page, CONFIG.companyName);
  } else {
    console.log('ℹ️ No company selected (COMPANY_NAME not configured)');
  }

  return selectModule(page, CONFIG.moduleName);
}

/**
 * Fully isolated login flow specifically for the Admin portal
 * @param {import('@playwright/test').Page} page
 * @param {string} adminEmail
 * @param {object} [options]
 * @param {boolean} [options.selectModule=true] - Whether to auto-click the
 *   configured admin module (CONFIG.moduleNameAdminJS) after login. Pass
 *   false to stay on the initial post-login dashboard, e.g. when the
 *   caller wants to find and click a different module button itself (the
 *   SSO dashboard issues one-time redirect tokens per domain, so navigating
 *   away and back invalidates the session — module selection must happen
 *   directly off this landing page, not via a fresh page.goto()).
 */
async function adminLoginFlow(page, adminEmail, options = {}) {
  const { selectModule: shouldSelectModule = true } = options;
  if (!adminEmail) {
    throw new Error('❌ adminLoginFlow failed: No admin email was provided.');
  }

  // Officers have no company to choose; selectModule waits for the module tile to render.
  await ssoLogin(page, adminEmail, '[ADMIN] ');

  if (!shouldSelectModule) {
    console.log('ℹ️ [ADMIN] Skipping module auto-selection — staying on the post-login dashboard.');
    return page;
  }

  // 5. Select the Module
  console.log(`📦 [ADMIN] Selecting module: "${CONFIG.moduleNameAdminJS}"`);
  return selectModule(page, CONFIG.moduleNameAdminJS);
}

/**
 * Wait for a URL pattern to match, refreshing the page if it takes too long.
 * @param {import('@playwright/test').Page} page
 * @param {string|RegExp} urlPattern - URL pattern to wait for
 * @param {number} timeoutMs - Timeout per attempt in ms (default 10000)
 * @param {number} maxRetries - Max number of refresh retries (default 3)
 */
async function waitForUrlOrRefresh(page, urlPattern, timeoutMs = 10000, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`⏳ [Attempt ${attempt}/${maxRetries}] Waiting for URL: ${urlPattern}`);
      await page.waitForURL(urlPattern, { timeout: timeoutMs });
      console.log(`✅ URL matched on attempt ${attempt}: ${page.url()}`);
      return;
    } catch {
      if (attempt < maxRetries) {
        console.warn(`⚠️ [Attempt ${attempt}] Page too slow (>${timeoutMs}ms). Refreshing tab...`);
        await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => { });
        await page.waitForTimeout(2000);
      } else {
        throw new Error(`❌ Page did not navigate to expected URL after ${maxRetries} attempts. Last URL: ${page.url()}`);
      }
    }
  }
}

/**
 * Wait for a selector/locator to be visible, refreshing the page if it takes too long.
 * @param {import('@playwright/test').Page} page
 * @param {string} selector - CSS selector to wait for
 * @param {number} timeoutMs - Timeout per attempt in ms (default 10000)
 * @param {number} maxRetries - Max number of refresh retries (default 3)
 */
async function waitForSelectorOrRefresh(page, selector, timeoutMs = 10000, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`⏳ [Attempt ${attempt}/${maxRetries}] Waiting for selector: ${selector}`);
      await page.waitForSelector(selector, { state: 'visible', timeout: timeoutMs });
      console.log(`✅ Selector visible on attempt ${attempt}: ${selector}`);
      return;
    } catch {
      if (attempt < maxRetries) {
        console.warn(`⚠️ [Attempt ${attempt}] Selector not visible (>${timeoutMs}ms). Refreshing tab...`);
        await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => { });
        await page.waitForTimeout(2000);
      } else {
        throw new Error(`❌ Selector "${selector}" not visible after ${maxRetries} attempts on ${page.url()}`);
      }
    }
  }
}

module.exports = {
  CONFIG,
  parseBoolean,
  scaledTimeout,
  getOtpFromGmail,
  findElementInFrames,
  findEmailField,
  findSendOtpButton,
  fillOtpCode,
  findLoginButton,
  loginAndNavigate,
  selectCompany,
  selectModule,
  getLatestOpenPage,
  fullLoginFlow,
  adminLoginFlow,
  waitForUrlOrRefresh,
  waitForSelectorOrRefresh,
};
