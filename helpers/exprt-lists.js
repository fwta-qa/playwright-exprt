// helpers/exprt-lists.js
// The controls of the EXPRT lists (Applications Listing and Licences), learned on demo (v1.10.0-beta.1):
//   - Filtering, sorting, search and pages all happen in the browser: no request is sent, so after each
//     action the test waits for the page to settle instead of waiting for a response.
//   - Filter opens a menu (Division, MSIC Code, Date Applied, Type, Expatriate Name, Passport No., NRIC Number).
//     Each item opens its own panel next to it. An applied filter shows as a chip with an X icon above the list.
//   - Several texts are shown in capitals by CSS only ("NEW", "DELETE", chip texts), so text matching here
//     ignores case. Card labels such as "MSIC Code" repeat the menu texts, so clicks are kept inside the panels.
const { test, expect } = require('@playwright/test');
const { CARD } = require('./exprt-cleanup');

const escape = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Waits until a change on the list has been drawn.
async function settle(page) {
  await page.waitForTimeout(400);
  await page.waitForLoadState('networkidle').catch(() => {});
  await expect(page.getByText('Loading, please wait...')).toHaveCount(0, { timeout: 20000 });
}

// The "N results" count of the list.
async function resultCount(page) {
  const text = page.getByText(/^\d+ results?$/).first();
  await expect(text, 'The list did not show its number of results').toBeVisible({ timeout: 20000 });
  await settle(page);
  return parseInt(await text.innerText(), 10);
}

// Shows every card on one page (Rows per page allows 1 to 100) and returns their texts.
async function allCards(page, rows = 100) {
  const box = page.locator('input[type="number"]').filter({ visible: true }).first();
  if (await box.count()) {
    if ((await box.inputValue()) !== String(rows)) {
      await box.fill(String(rows));
      await box.press('Enter');
      await settle(page);
    }
  }
  return (await page.locator(CARD).allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim());
}

const filterButton = page => page.getByRole('button', { name: /filter/i }).first();

// The Filter menu: the smallest visible element holding both its first and its last item.
const filterMenu = page =>
  page.locator('div').filter({ has: page.getByText('Division', { exact: true }) })
    .filter({ has: page.getByText('NRIC Number', { exact: true }) }).filter({ visible: true }).last();

async function openFilterItem(page, item) {
  await filterButton(page).click();
  const menu = filterMenu(page);
  await expect(menu, 'The Filter menu did not open').toBeVisible({ timeout: 10000 });
  await menu.getByText(item, { exact: true }).click();
}

// A search panel (Division, MSIC Code): type, then click the option inside the panel.
async function pickFromPanel(page, placeholder, value, option) {
  await page.getByPlaceholder(placeholder).fill(value);
  const panel = page.locator('div').filter({ has: page.getByPlaceholder(placeholder) })
    .filter({ hasText: 'Recently searched' }).filter({ visible: true }).last();
  const choice = panel.getByText(option).first();
  await expect(choice, `No "${value}" option in the ${placeholder.replace(/\.+$/, '')} panel`).toBeVisible({ timeout: 10000 });
  await choice.click();
  await settle(page);
}

const FILTERS = {
  // Each applies one filter. The test is responsible for removing it again (removeChip).
  division: (page, value) => test.step(`Filter: Division ${value}`, async () => {
    await openFilterItem(page, 'Division');
    await pickFromPanel(page, 'Search divisions...', value, new RegExp(`^${escape(value)}$`, 'i'));
  }),
  msic: (page, code) => test.step(`Filter: MSIC Code ${code}`, async () => {
    await openFilterItem(page, 'MSIC Code');
    await pickFromPanel(page, 'Search Msic Code...', code, new RegExp(`^${escape(code)}\\b`));
  }),
  type: (page, type) => test.step(`Filter: Type ${type}`, async () => {
    await openFilterItem(page, 'Type');
    const panel = page.locator('div').filter({ hasText: 'Select Application Type' })
      .filter({ has: page.getByText('Renew', { exact: true }) }).filter({ visible: true }).last();
    await panel.getByText(type, { exact: true }).click();
    await settle(page);
  }),
  dateApplied: (page, fromIso, toIso) => test.step(`Filter: Date Applied ${fromIso} to ${toIso}`, async () => {
    await openFilterItem(page, 'Date Applied');
    await page.getByPlaceholder('From', { exact: true }).fill(fromIso);
    await page.getByPlaceholder('To', { exact: true }).fill(toIso);
    await page.getByRole('button', { name: 'Search', exact: true }).filter({ visible: true }).last().click();
    await settle(page);
  }),
  text: (page, item, placeholder, value) => test.step(`Filter: ${item} "${value}"`, async () => {
    await openFilterItem(page, item);
    await page.getByPlaceholder(placeholder, { exact: true }).fill(value);
    await page.getByRole('button', { name: 'Search', exact: true }).filter({ visible: true }).last().click();
    await settle(page);
  }),
};

// The chip of an applied filter (a bordered box with an X icon). Its text is matched without case.
// Cards also have a border, an icon and texts like "RENEW" or "KUCHING", so anything holding an application
// number is excluded: clicking a card's icon would open the application.
const chip = (page, text) =>
  page.locator('div.border').filter({ hasText: new RegExp(escape(text), 'i') }).filter({ hasNotText: 'Application No.' })
    .filter({ has: page.locator('svg') }).filter({ visible: true }).last();

async function removeChip(page, text) {
  await test.step(`Remove the "${text}" chip with its X`, async () => {
    const c = chip(page, text);
    await expect(c, `No "${text}" chip`).toBeVisible();
    await c.locator('svg').last().click();
    await settle(page);
    await expect(chip(page, text), `The "${text}" chip is still shown`).toHaveCount(0);
  });
}

async function sortBy(page, direction) {
  await test.step(`Sort by Date: ${direction}`, async () => {
    await page.getByRole('button', { name: /sort by date/i }).first().click();
    await page.getByText(direction, { exact: true }).filter({ visible: true }).last().click();
    await settle(page);
  });
}

// The status filters above the list (All, Draft, ...). They come before the cards in the page, so .first().
async function showStatus(page, status) {
  await page.getByText(status, { exact: true }).first().click();
  await settle(page);
}

const searchBox = page => page.getByPlaceholder('Search', { exact: true }).first();

async function search(page, value) {
  await searchBox(page).fill(value);
  await searchBox(page).press('Enter');
  await settle(page);
}

module.exports = {
  settle, resultCount, allCards, filterButton, filterMenu, openFilterItem, FILTERS, chip, removeChip, sortBy, showStatus, searchBox, search,
};
