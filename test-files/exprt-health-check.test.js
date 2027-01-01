// exprt-health-check.test.js
// Feature: a quick, read-only health check of EXPRT. This is what `npm run test:exprt` runs.
//
// It logs in once (choosing the company) and then looks at every EXPRT page: the Applications Listing (EP),
// the Licences listing (Labour Licence), Roles & Permissions (Settings), one application and one licence.
// It never submits or edits anything, so it is safe on every environment. The two exceptions are
// TC-CHECK-007 and 008: New Application and Renew Application create a draft as soon as Proceed is clicked,
// so those tests delete exactly the draft they created before they finish.
//
// The tests run in order and share one browser session: if the login fails, the rest are skipped.
const { test, expect, devices } = require('@playwright/test');
const { CONFIG } = require('../helpers/login-helpers');
const { testCase, recordTestData, attachScreenshot } = require('../helpers/test-case');
const { loginToExprt } = require('../helpers/exprt-auth');
const { CARD, LICENCE_CARD, findCard, deleteDraftApplication, gotoSafely } = require('../helpers/exprt-cleanup');
const {
  referenceFromCard, statusFromCard, referenceFromForm, applicationIdFromUrl, referenceForId, licenceNumberFromCard, licenceStatusFromCard,
} = require('../helpers/exprt-cards');

// The EXPRT menu, learned on demo: menu link -> page.
const PAGES = {
  applications: { link: 'EP', path: '/expat/applications/', title: 'Applications Listing' },
  licences: { link: 'Labour Licence', path: '/expat/license_applications/', title: 'Licences' },
  settings: { link: 'Settings', path: '/expat/roles_permissions/', title: 'Roles & Permissions' },
};
const APPLICATION_STATUSES = ['All', 'Draft', 'Pending Action', 'In Progress', 'Approved', 'Rejected'];
const LICENCE_STATUSES = ['All', 'Pending Action', 'In Progress', 'Approved', 'Rejected'];
const LIST_API = /\/api\/expat_application\/index/;

let context;
let exprtPage;
let listUrl; // the Applications Listing address, where the login lands

// Clicks a link in the EXPRT menu and checks the page it opens.
async function goToPage(page, { link, path, title }) {
  await test.step(`Click ${link} in the menu`, async () => {
    await page.getByRole('link', { name: link, exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`${path.replace(/\//g, '\\/')}?(\\?|$)`), { timeout: 30000 });
    await page.waitForLoadState('networkidle').catch(() => {});
    await expect(page.getByText(title, { exact: true }).first(), `The page title "${title}" is not shown`).toBeVisible({ timeout: 20000 });
  });
}

// A visible pop-up by its text. Some EXPRT pop-ups are MUI dialogs (role="dialog"), others plain overlays
// (role="presentation", e.g. "Choose your Pass"), so look for both.
const popup = (page, text) =>
  page.locator('[role="dialog"], [role="presentation"]').filter({ hasText: text }).filter({ visible: true }).last();

// A button by its visible text. The icons inside some buttons are part of their name, so not exact.
const button = (page, name) => page.getByRole('button', { name }).first();

async function expectStatuses(page, statuses) {
  for (const status of statuses) {
    await expect(page.getByText(status, { exact: true }).first(), `Status filter "${status}"`).toBeVisible();
  }
}

// The "N results" count of a list, once it has finished loading.
async function resultCount(page) {
  const text = page.getByText(/^\d+ results?$/).first();
  await expect(text, 'The list did not show its number of results').toBeVisible({ timeout: 20000 });
  await expect(page.getByText('Loading, please wait...')).toHaveCount(0, { timeout: 20000 });
  return parseInt(await text.innerText(), 10);
}

// The list API answer for the Applications Listing (id and application number of every application).
async function loadApplicationsList(page) {
  const answer = page.waitForResponse(r => LIST_API.test(r.url()) && r.request().method() === 'GET', { timeout: 30000 });
  await gotoSafely(page, listUrl);
  const json = await (await answer).json();
  await page.waitForLoadState('networkidle').catch(() => {});
  return json;
}

// "+" > New Application or Renew Application > Employment Pass > Proceed. Returns the draft's id and number.
// Proceed creates the draft, so the caller must delete it (see draftTest below).
async function openDraft(page, option, created) {
  await test.step('Open the "+" menu', async () => {
    // The list must have finished loading, or the menu closes again as the list renders.
    await resultCount(page);
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.getByRole('button', { name: 'Create new application' }).click();
    // Let the menu finish its opening animation, or the click lands on the card behind it.
    await page.waitForTimeout(800);
    // The menu labels only react to the smallest element holding the text (as in exprt-al-autofill).
    await expect(page.locator(':text("New Application")').first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator(':text("Renew Application")').first()).toBeVisible();
  });

  await test.step(`Click ${option}`, async () => {
    await page.locator(`:text("${option}")`).first().click();
    // "Choose your Pass" is an overlay, not a dialog (see popup()).
  });

  await test.step('Choose Employment Pass', async () => {
    const dialog = popup(page, 'Choose your Pass');
    await expect(dialog).toBeVisible({ timeout: 15000 });
    await expect(dialog).toContainText('Employment Pass');
    await attachScreenshot(page, `${option}: Choose your Pass`, { fullPage: false });
    await dialog.getByRole('button', { name: 'SELECT', exact: true }).first().click();
  });

  await test.step('Click Proceed on Important Notes', async () => {
    const dialog = popup(page, 'Important Notes');
    await expect(dialog).toBeVisible({ timeout: 15000 });
    const proceed = dialog.getByRole('button', { name: /proceed/i }).last();
    await proceed.scrollIntoViewIfNeeded();
    await proceed.click();
  });

  return test.step('Verify the draft form opens', async () => {
    await expect(page, 'The draft form did not open after Proceed').toHaveURL(/\/expat\/applications\/ap\/\?id=/, { timeout: 30000 });
    created.applicationId = applicationIdFromUrl(page.url());
    const header = option === 'Renew Application' ? 'Add Renewal Application' : 'Add New Application';
    await expect(page.getByText(header, { exact: false }).first(), `"${header}" is not shown`).toBeVisible({ timeout: 30000 });
    await expect(page.getByText('Loading, please wait...')).toHaveCount(0, { timeout: 30000 });
    await expect.poll(async () => referenceFromForm(await page.locator('body').innerText()), {
      message: 'The form does not show the application number ("No. XXXXXX")', timeout: 20000,
    }).toBeTruthy();
    created.reference = referenceFromForm(await page.locator('body').innerText());
    test.info().annotations.push({ type: 'Draft created and deleted', description: `${created.reference} (${created.applicationId})` });
    await attachScreenshot(page, `${option} draft form`);
    return created;
  });
}

// New and Renew Application: open a draft, check it, and always delete the draft afterwards.
async function draftTest(option) {
  const before = await test.step('Note the applications that already exist', async () => {
    const json = await loadApplicationsList(exprtPage);
    return new Set((json.expat_applications || []).map(x => (x.expat_application || x).id));
  });

  const created = {};
  let failure;
  try {
    await openDraft(exprtPage, option, created);
  } catch (error) {
    failure = error;
  }

  // Runs even if a check above failed, as long as a draft was created.
  if (!created.reference) {
    const json = await loadApplicationsList(exprtPage).catch(() => null);
    if (json) {
      if (!created.applicationId) {
        // The form never opened: the draft is the one application that was not there before.
        const fresh = (json.expat_applications || []).map(x => x.expat_application || x).filter(a => !before.has(a.id));
        if (fresh.length === 1 && fresh[0].status === 'draft') created.applicationId = fresh[0].id;
        else if (fresh.length > 1) test.info().annotations.push({ type: 'Finding', description: `${fresh.length} new applications appeared during the test; none deleted, check the list.` });
      }
      if (created.applicationId) created.reference = referenceForId(json, created.applicationId);
    }
  }
  if (created.reference && created.applicationId) {
    await deleteDraftApplication(exprtPage, listUrl, created);
  } else if (failure) {
    test.info().annotations.push({ type: 'Finding', description: 'The test could not tell which draft it created, so nothing was deleted. Check the Draft list.' });
  }
  if (failure) throw failure;

  await test.step('Verify the draft is gone from the list', async () => {
    expect(await findCard(exprtPage, listUrl, created.reference), `${created.reference} is still listed after Delete`).toBeNull();
  });
}

test.describe('Health check (view only)', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext({ ...devices['Desktop Chrome'] });
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test(
    'TC-CHECK-001: Verify able to log in, choose the company and open EXPRT',
    testCase({
      tag: '@check',
      data: `Registered employer account; ${CONFIG.decoyOtpEnabled ? `OTP ${CONFIG.decoyOtpCode}` : 'OTP from Gmail'}; company ${CONFIG.companyName || '(COMPANY_NAME not set)'}`,
      actions: ['Open the SSO login page.', 'Enter the email and OTP and click Login.', 'Choose the company.', `Click ${CONFIG.moduleName} on the dashboard.`],
      expected: 'EXPRT opens in a new tab on the Applications Listing',
    }),
    async () => {
      test.setTimeout(120000);
      const page = await context.newPage();
      exprtPage = await loginToExprt(page);
      listUrl = exprtPage.url().split('?')[0];
    }
  );

  test(
    'TC-CHECK-002: Verify able to view the Applications Listing',
    testCase({
      tag: '@check',
      actions: ['Click EP in the EXPRT menu.'],
      expected: 'Applications Listing shows every status filter, Filter, Sort by Date, Search, the "+" button and its number of results',
    }),
    async () => {
      await goToPage(exprtPage, PAGES.applications);
      await test.step('Verify the status filters and list controls', async () => {
        await expectStatuses(exprtPage, APPLICATION_STATUSES);
        for (const name of ['Filter', 'Sort by Date']) await expect(button(exprtPage, name), `Button "${name}"`).toBeVisible();
        await expect(exprtPage.getByPlaceholder('Search')).toBeVisible();
        await expect(exprtPage.getByRole('button', { name: 'Create new application' })).toBeVisible();
        recordTestData('Applications listed', await resultCount(exprtPage));
      });
      const version = ((await exprtPage.locator('body').innerText()).match(/v\d+\.\d+\.\d+[\w.-]*/) || [])[0];
      if (version) test.info().annotations.push({ type: 'Site version', description: version });
      await attachScreenshot(exprtPage, 'Applications Listing');
    }
  );

  test(
    'TC-CHECK-003: Verify able to view the Licences listing',
    testCase({
      tag: '@check',
      actions: ['Click Labour Licence in the EXPRT menu.'],
      expected: 'Licences shows every status filter, Filter, Sort by Date, Search and its number of results',
    }),
    async () => {
      await goToPage(exprtPage, PAGES.licences);
      await test.step('Verify the status filters and list controls', async () => {
        await expectStatuses(exprtPage, LICENCE_STATUSES);
        for (const name of ['Filter', 'Sort by Date']) await expect(button(exprtPage, name), `Button "${name}"`).toBeVisible();
        await expect(exprtPage.getByPlaceholder('Search')).toBeVisible();
        recordTestData('Licences listed', await resultCount(exprtPage));
      });
      await attachScreenshot(exprtPage, 'Licences');
    }
  );

  test(
    'TC-CHECK-004: Verify able to view Roles & Permissions',
    testCase({
      tag: '@check',
      actions: ['Click Settings in the EXPRT menu.'],
      expected: 'Roles & Permissions shows Roles Management, Permissions Management, the company roles and the System Users table; nothing is changed',
    }),
    async () => {
      await goToPage(exprtPage, PAGES.settings);
      await test.step('Verify the roles and the system users', async () => {
        for (const name of ['Roles Management', 'Permissions Management']) await expect(button(exprtPage, name), `Button "${name}"`).toBeVisible();
        await expect(exprtPage.getByText('System Users', { exact: true }).first()).toBeVisible();
        await expect(exprtPage.getByText('Company Admin', { exact: true }).first()).toBeVisible();
        for (const heading of ['NAME', 'EMAIL', 'CURRENT ROLES', 'ASSIGN ROLES']) {
          // Shown in capitals by CSS; the text itself is "Name", "Email" ...
          await expect(exprtPage.getByText(new RegExp(`^${heading}$`, 'i')).first(), `System Users column "${heading}"`).toBeVisible();
        }
        const assign = exprtPage.getByRole('button', { name: 'Assign Role' });
        await expect(assign.first(), 'System Users lists nobody').toBeVisible();
        recordTestData('System users listed', await assign.count());
        const roles = await exprtPage.getByText(/^Name: \w+$/).allInnerTexts();
        recordTestData('Roles', roles.map(r => r.replace('Name: ', '')).join(', '));
      });
      await attachScreenshot(exprtPage, 'Roles & Permissions');
    }
  );

  test(
    'TC-CHECK-005: Verify able to open an application',
    testCase({
      tag: '@check',
      data: 'The first application that is not a draft (a draft if there is no other)',
      actions: ['Click EP in the EXPRT menu.', 'Click an application card.'],
      expected: 'Application Details opens with the application number, status and sections 01 to 04; nothing is changed',
    }),
    async () => {
      await goToPage(exprtPage, PAGES.applications);
      const card = await test.step('Pick an application', async () => {
        test.skip((await resultCount(exprtPage)) === 0, 'No application on the Applications Listing yet');
        // Prefer a submitted application over a draft: opening a draft opens its editable form.
        for (let pageNo = 1; pageNo <= 5; pageNo++) {
          if (pageNo > 1) {
            const button = exprtPage.getByRole('button', { name: String(pageNo), exact: true });
            if (!(await button.isVisible().catch(() => false))) break;
            await button.click();
            await exprtPage.waitForLoadState('networkidle').catch(() => {});
            await exprtPage.waitForTimeout(1000);
          }
          const cards = exprtPage.locator(CARD);
          for (let i = 0; i < (await cards.count()); i++) {
            if (statusFromCard(await cards.nth(i).innerText()) !== 'DRAFT') return cards.nth(i);
          }
        }
        await exprtPage.goto(listUrl);
        await exprtPage.waitForLoadState('networkidle').catch(() => {});
        return exprtPage.locator(CARD).first();
      });
      const text = await card.innerText();
      const reference = referenceFromCard(text);
      const status = statusFromCard(text);
      recordTestData('Application', `${reference} (${status})`);

      await test.step(`Click the card of ${reference}`, async () => {
        await card.click({ position: { x: 20, y: 20 } });
        await expect(exprtPage).toHaveURL(/\/expat\/applications\/ap\/\?id=/, { timeout: 20000 });
        await exprtPage.waitForLoadState('networkidle').catch(() => {});
      });
      await test.step('Verify Application Details opens', async () => {
        if (status !== 'DRAFT') {
          await expect(exprtPage).toHaveURL(/view=true/);
          // The title and section names share elements with other text, so check the page text.
          const body = exprtPage.locator('body');
          await expect(body).toContainText('Application Details', { timeout: 20000 });
          await expect(body).toContainText(new RegExp(`Status\\s*${status}`, 'i'), { timeout: 20000 });
          for (const section of ['01 Corporate Details', '02 Expatriate Details', '03 Additional Supporting Document', '04 Declaration']) {
            await expect(body, `Section "${section}"`).toContainText(new RegExp(section.replace(' ', '\\s*')));
          }
        }
        await expect(exprtPage.locator('body')).toContainText(reference, { timeout: 20000 });
        await attachScreenshot(exprtPage, `Application ${reference}`);
      });
    }
  );

  test(
    'TC-CHECK-006: Verify able to open a labour licence',
    testCase({
      tag: '@check',
      data: 'The first licence on the Licences listing',
      actions: ['Click Labour Licence in the EXPRT menu.', 'Click a licence card.'],
      expected: 'The licence opens with its number; nothing is changed (skipped when the company has no licence)',
    }),
    async () => {
      await goToPage(exprtPage, PAGES.licences);
      const count = await resultCount(exprtPage);
      test.skip(count === 0, 'No labour licence for this company yet (the Licences listing shows 0 results)');
      const card = exprtPage.locator(LICENCE_CARD).first();
      await expect(card, 'A licence is counted but no card is shown').toBeVisible({ timeout: 20000 });
      const text = (await card.innerText()).replace(/\s+/g, ' ');
      const number = licenceNumberFromCard(text);
      expect(number, `The licence card shows no licence number: "${text.slice(0, 80)}"`).toBeTruthy();
      recordTestData('Licence', `${number} (${licenceStatusFromCard(text) || 'status not read'})`);
      await test.step(`Click the card of ${number}`, async () => {
        // Top-left corner, as for application cards (checked on demo: it opens the licence).
        await card.click({ position: { x: 20, y: 20 } });
        await expect(exprtPage).toHaveURL(/\/expat\/license_applications\/view\/\?id=/, { timeout: 20000 });
        await exprtPage.waitForLoadState('networkidle').catch(() => {});
      });
      await test.step('Verify Labour Licence Details opens', async () => {
        const body = exprtPage.locator('body');
        await expect(body).toContainText('Labour Licence Details', { timeout: 20000 });
        await expect(body, 'The licence number is not shown').toContainText(`Labour Licence (${number})`);
        await attachScreenshot(exprtPage, `Licence ${number}`);
      });
    }
  );

  test(
    'TC-CHECK-007: Verify able to open a New Application draft and delete it',
    testCase({
      tag: '@check',
      data: 'Pass: Employment Pass',
      actions: [
        'On the Applications Listing click "+", then New Application.',
        'Choose Employment Pass (SELECT).',
        'Click Proceed on Important Notes.',
        'Check the draft form (nothing is filled in).',
        'Delete the draft created by the test (Delete, then DELETE).',
      ],
      expected: '"+" offers New and Renew Application; the draft opens on "Add New Application" with its number; the draft is deleted afterwards',
      scenario: 'EXPRT creates the draft as soon as Proceed is clicked, so the test deletes exactly that draft and leaves no data behind.',
    }),
    async () => {
      test.setTimeout(180000);
      await goToPage(exprtPage, PAGES.applications);
      await draftTest('New Application');
    }
  );

  test(
    'TC-CHECK-008: Verify able to open a Renew Application draft and delete it',
    testCase({
      tag: '@check',
      data: 'Pass: Employment Pass (the only pass that can be renewed)',
      actions: [
        'On the Applications Listing click "+", then Renew Application.',
        'Choose Employment Pass (SELECT).',
        'Click Proceed on Important Notes.',
        'Check the draft form (nothing is filled in).',
        'Delete the draft created by the test (Delete, then DELETE).',
      ],
      expected: 'The draft opens on "Add Renewal Application" with its number; the draft is deleted afterwards',
      scenario: 'EXPRT creates the renewal draft as soon as Proceed is clicked, so the test deletes exactly that draft and leaves no data behind.',
    }),
    async () => {
      test.setTimeout(180000);
      await goToPage(exprtPage, PAGES.applications);
      await draftTest('Renew Application');
    }
  );
});
