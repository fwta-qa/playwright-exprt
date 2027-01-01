// helpers/exprt-cleanup.js
// Deletes a draft application that a test created, and nothing else (same idea as HAVEN's haven-cleanup.js).
//
// Learned on demo: each card on the Applications Listing has a Delete button (drafts only). Delete opens
// "Confirm Deletion: Are you sure you want to delete application <No.>?" with CANCEL / DELETE, which calls
// DELETE /api/expat_application/<id> and shows "Application deleted successfully."
const { test, expect } = require('@playwright/test');
const { statusFromCard } = require('./exprt-cards');

const CARD = 'div[style*="min-height: 140px"]';
// A card on the Licences listing: built differently (no min-height), a clickable box with a shadow.
const LICENCE_CARD = 'div.cursor-pointer[style*="box-shadow"]';

// The card of one application. Card text has no spaces between its parts in the DOM, so match the
// exact element with the application number instead of the card text.
const cardOf = (page, reference) => page.locator(CARD).filter({ has: page.getByText(reference, { exact: true }) });

// Goes through the list pages (All) until the application's card is shown. Returns the card or null.
// Opens an address. Seen on demo (2 Jan 2027): right after a menu click or a delete the page can still be
// loading, and page.goto() then fails with "interrupted by another navigation". Let that load finish and go again.
async function gotoSafely(page, url) {
  try {
    await page.goto(url);
  } catch (error) {
    if (!/interrupted by another navigation/i.test(error.message)) throw error;
    await page.waitForLoadState('load').catch(() => {});
    await page.goto(url);
  }
}

async function findCard(page, listUrl, reference, maxPages = 10) {
  await gotoSafely(page, listUrl);
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.locator(CARD).first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
  for (let pageNo = 1; pageNo <= maxPages; pageNo++) {
    if (pageNo > 1) {
      const button = page.getByRole('button', { name: String(pageNo), exact: true });
      if (!(await button.isVisible().catch(() => false))) return null;
      await button.click();
      await page.waitForLoadState('networkidle').catch(() => {});
      await page.waitForTimeout(1000);
    }
    const card = cardOf(page, reference);
    if ((await card.count()) === 1) return card;
  }
  return null;
}

// Deletes the draft with this application number and id. Refuses anything that is not a draft.
async function deleteDraftApplication(page, listUrl, { reference, applicationId }) {
  await test.step(`Delete the draft ${reference}`, async () => {
    const card = await findCard(page, listUrl, reference);
    expect(card, `Draft ${reference} not found on the Applications Listing`).toBeTruthy();
    const status = statusFromCard(await card.innerText());
    expect(status, `${reference} is ${status}, not a draft: not deleting it`).toBe('DRAFT');

    await card.getByRole('button', { name: 'Delete' }).click();
    const dialog = page.getByRole('dialog').filter({ hasText: 'Confirm Deletion' });
    await expect(dialog).toContainText(`delete application ${reference}`);

    // Shown as "CANCEL" / "DELETE" by CSS; the button text itself is "Cancel" / "Delete".
    const [deleted] = await Promise.all([
      page.waitForResponse(
        r => r.request().method() === 'DELETE' && r.url().includes(`/api/expat_application/${applicationId}`),
        { timeout: 20000 }
      ),
      dialog.getByRole('button', { name: /^delete$/i }).click(),
    ]);
    expect(deleted.status(), `Deleting ${reference} failed`).toBe(200);
    await expect(page.getByText('Application deleted successfully.').first()).toBeVisible({ timeout: 10000 });
  });
}

module.exports = { CARD, LICENCE_CARD, gotoSafely, cardOf, findCard, deleteDraftApplication };
