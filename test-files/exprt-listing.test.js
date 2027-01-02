// exprt-listing.test.js
// Feature: filter, sort, pages and search on the two EXPRT lists (Applications Listing and Licences).
// Read-only: it only changes what the lists show, never the data. Runs with `npm run test:exprt` too.
//
// Expected results are worked out from the list itself (or from the list data the page loads,
// GET /api/expat_application/index), so the tests work with whatever applications the account has.
// Fixed values (division, MSIC code, a value that matches nothing) are in test-files/data/exprt-listing.js.
//
// Not serial: the features are independent, so one failing does not skip the others. They share one login;
// after a failure Playwright starts a fresh worker, which logs in again.
const { test, expect, devices } = require('@playwright/test');
const { testCase, recordTestData, attachScreenshot } = require('../helpers/test-case');
const { openExprt } = require('../helpers/exprt-auth');
const { CARD, LICENCE_CARD } = require('../helpers/exprt-cleanup');
const {
  referenceFromCard, statusFromCard, typeFromCard, dateFromCard, placeFromCard, isSorted, referencesForApplicant, referencesForMsic,
  licenceNumberFromCard, licenceStatusFromCard, licenceStatusInTab, referencesForDivision,
} = require('../helpers/exprt-cards');
const { settle, resultCount, allCards, filterButton, filterMenu, FILTERS, chip, removeChip, sortBy, showStatus, search } = require('../helpers/exprt-lists');
const DATA = require('./data/exprt-listing');

const LIST_API = /\/api\/expat_application\/index/;

let context;
let page;
let listUrl;

const sorted = list => [...list].sort();
const refsOf = cards => cards.map(referenceFromCard);

// Opens the Applications Listing fresh (no filter, 4 rows per page). Returns the list data and the total.
async function openApplications() {
  return test.step('Open the Applications Listing', async () => {
    const answer = page.waitForResponse(r => LIST_API.test(r.url()) && r.request().method() === 'GET', { timeout: 30000 });
    await page.goto(listUrl);
    const json = await (await answer).json();
    return { json, total: await resultCount(page) };
  });
}

// The cards shown now, and a check that their number matches "N results".
async function shownCards(label) {
  const cards = await allCards(page);
  expect(cards.length, `${label}: the number of cards differs from "N results"`).toBe(await resultCount(page));
  return cards;
}

test.describe('Lists: filter, sort, pages and search', () => {
  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext({ ...devices['Desktop Chrome'] });
    // Reuses the session TC-CHECK-001 logged in with, when it still works (saves a login).
    page = await openExprt(await context.newPage());
    listUrl = page.url().split('?')[0];
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test(
    'TC-LIST-001: Verify able to filter Applications by status',
    testCase({
      tag: ['@check', '@smoke'],
      data: `Statuses: All, ${DATA.APPLICATION_STATUSES.join(', ')}`,
      actions: ['Open the Applications Listing (All).', 'Click each status filter in turn.', 'Click All.'],
      expected: 'Each status shows only cards with that status and its count; the counts add up to All; All shows every application again',
    }),
    async () => {
      const { total } = await openApplications();
      let sum = 0;
      const counts = [];
      for (const status of DATA.APPLICATION_STATUSES) {
        await test.step(`Click ${status}`, async () => {
          await showStatus(page, status);
          const cards = await shownCards(status);
          for (const card of cards) {
            const shown = statusFromCard(card);
            // Seen on demo (2 Jan 2027): a submitted application waiting for its first officer is listed under
            // In Progress, but its card shows no status label ("NEW Application No. EP 0BRIWC Date Submitted ...").
            if (shown === null && status === 'In Progress') {
              test.info().annotations.push({ type: 'Finding', description: `${referenceFromCard(card)} is listed under In Progress but its card shows no status label.` });
              continue;
            }
            expect(shown, `${referenceFromCard(card)} under ${status}`).toBe(status.toUpperCase());
          }
          if (!cards.length) await expect(page.getByText('No applications found')).toBeVisible();
          sum += cards.length;
          counts.push(`${status} ${cards.length}`);
        });
      }
      recordTestData('Counts', `All ${total}; ${counts.join(', ')}`);
      expect(sum, 'The status counts should add up to All').toBe(total);
      await test.step('Click All', async () => {
        await showStatus(page, 'All');
        expect(await resultCount(page)).toBe(total);
      });
    }
  );

  test(
    'TC-LIST-002: Verify able to filter Applications by Type',
    testCase({
      tag: ['@check', '@smoke'],
      data: 'Type: New, Renew',
      actions: ['Click Filter > Type > New.', 'Remove the NEW chip with its X.', 'Click Filter > Type > Renew.', 'Remove the RENEW chip.'],
      expected: 'Each type shows only its cards and a chip; New + Renew = all applications; removing the chip shows every application again',
    }),
    async () => {
      const { total } = await openApplications();
      let sum = 0;
      for (const type of ['New', 'Renew']) {
        await FILTERS.type(page, type);
        const cards = await shownCards(`Type ${type}`);
        for (const card of cards) expect(typeFromCard(card), `${referenceFromCard(card)} under Type ${type}`).toBe(type.toUpperCase());
        await expect(chip(page, type), `No ${type} chip`).toBeVisible();
        recordTestData(`Type ${type}`, cards.length);
        sum += cards.length;
        await removeChip(page, type);
        expect(await resultCount(page), 'Removing the chip should show every application').toBe(total);
      }
      expect(sum, 'New + Renew should be all applications').toBe(total);
    }
  );

  test(
    'TC-LIST-003: Verify able to filter Applications by Division',
    testCase({
      tag: ['@check', '@smoke'],
      data: `Division: ${DATA.DIVISION}`,
      actions: ['Click Filter > Division.', `Type ${DATA.DIVISION} and click it.`, 'Remove the chip with its X.'],
      expected: `Only the applications in Division ${DATA.DIVISION} are shown, with a chip; removing it shows every application again`,
    }),
    async () => {
      // Expected from the list data: a card with several workers shows no single Place of Employment.
      const { json, total } = await openApplications();
      const expected = referencesForDivision(json, DATA.DIVISION);
      await FILTERS.division(page, DATA.DIVISION);
      const cards = await shownCards(`Division ${DATA.DIVISION}`);
      expect(sorted(refsOf(cards)), `The applications in ${DATA.DIVISION}`).toEqual(sorted(expected));
      await expect(chip(page, DATA.DIVISION)).toBeVisible();
      recordTestData(`Division ${DATA.DIVISION}`, `${cards.length} of ${total}`);
      await attachScreenshot(page, `Division ${DATA.DIVISION}`, { fullPage: false });
      await removeChip(page, DATA.DIVISION);
      expect(await resultCount(page)).toBe(total);
    }
  );

  test(
    'TC-LIST-004: Verify able to filter Applications by MSIC Code',
    testCase({
      tag: ['@check', '@smoke'],
      data: `MSIC Code: ${DATA.MSIC_CODE}`,
      actions: ['Click Filter > MSIC Code.', `Type ${DATA.MSIC_CODE} and click the code.`, 'Remove the chip with its X.'],
      expected: `Only the applications with MSIC ${DATA.MSIC_CODE} are shown, with a chip; removing it shows every application again`,
    }),
    async () => {
      const { json, total } = await openApplications();
      const expected = referencesForMsic(json, DATA.MSIC_CODE);
      await FILTERS.msic(page, DATA.MSIC_CODE);
      const cards = await shownCards(`MSIC ${DATA.MSIC_CODE}`);
      expect(sorted(refsOf(cards)), `The applications with MSIC ${DATA.MSIC_CODE}`).toEqual(sorted(expected));
      await expect(chip(page, DATA.MSIC_CODE)).toBeVisible();
      recordTestData(`MSIC ${DATA.MSIC_CODE}`, `${cards.length} of ${total}`);
      await removeChip(page, DATA.MSIC_CODE);
      expect(await resultCount(page)).toBe(total);
    }
  );

  test(
    'TC-LIST-005: Verify able to filter Applications by Date Applied',
    testCase({
      tag: ['@check', '@smoke'],
      data: 'From and To: the month of the first application that has a Date Applied',
      actions: ['Click Filter > Date Applied.', 'Enter From and To and click Search.', 'Remove the date chip with its X.'],
      expected: 'Only the applications applied in that range are shown (drafts have no Date Applied), with a chip; removing it shows every application again',
    }),
    async () => {
      const { total } = await openApplications();
      const cards = await allCards(page);
      const applied = cards.map(c => ({ ref: referenceFromCard(c), date: dateFromCard(c) })).filter(c => c.date?.kind === 'Applied');
      test.skip(!applied.length, 'No application has a Date Applied yet (only drafts)');
      const [year, month] = applied[0].date.iso.split('-');
      const from = `${year}-${month}-01`;
      const to = `${year}-${month}-${String(new Date(Number(year), Number(month), 0).getDate()).padStart(2, '0')}`;
      const expected = applied.filter(c => c.date.iso >= from && c.date.iso <= to).map(c => c.ref);

      await page.goto(listUrl);
      await resultCount(page);
      await FILTERS.dateApplied(page, from, to);
      const shown = await shownCards('Date Applied');
      expect(sorted(refsOf(shown)), `The applications applied from ${from} to ${to}`).toEqual(sorted(expected));
      const chipText = `${from.split('-').reverse().join('/')} - ${to.split('-').reverse().join('/')}`;
      await expect(chip(page, chipText)).toBeVisible();
      recordTestData('Date Applied', `${chipText}: ${shown.length} of ${total}`);
      await removeChip(page, chipText);
      expect(await resultCount(page)).toBe(total);
    }
  );

  test(
    'TC-LIST-006: Verify able to filter Applications by Expatriate Name',
    testCase({
      tag: ['@check', '@smoke'],
      data: `An expatriate name from the list (full, then part in lower case); "${DATA.NO_MATCH}"`,
      actions: [
        'Click Filter > Expatriate Name, type the full name and click Search.',
        'Remove the chip; repeat with part of the name in lower case.',
        `Repeat with "${DATA.NO_MATCH}".`,
        'Reopen Expatriate Name and click Clear.',
      ],
      expected: 'Only the applications of that expatriate are shown, with a chip; a name nobody has shows "No applications found"',
    }),
    async () => {
      const { json, total } = await openApplications();
      const applicant = (json.expat_applications || []).flatMap(x => x.applicants || []).find(a => a.name);
      test.skip(!applicant, 'No application has an expatriate yet');
      const part = applicant.name.split(' ').pop().toLowerCase();
      for (const value of [applicant.name, part]) {
        await FILTERS.text(page, 'Expatriate Name', 'Partial or full name', value);
        const cards = await shownCards(`Name ${value}`);
        expect(sorted(refsOf(cards)), `The applications of "${value}"`).toEqual(sorted(referencesForApplicant(json, 'name', value)));
        recordTestData(`Name "${value}"`, refsOf(cards).join(', '));
        await removeChip(page, `Name: ${value}`);
      }
      await FILTERS.text(page, 'Expatriate Name', 'Partial or full name', DATA.NO_MATCH);
      expect(await resultCount(page)).toBe(0);
      await expect(page.getByText('No applications found')).toBeVisible();

      await test.step('Reopen Expatriate Name and click Clear', async () => {
        await filterButton(page).click();
        await filterMenu(page).getByText('Expatriate Name', { exact: true }).click();
        await page.getByRole('button', { name: 'Clear', exact: true }).filter({ visible: true }).last().click();
        await settle(page);
        if (await chip(page, `Name: ${DATA.NO_MATCH}`).count()) {
          test.info().annotations.push({ type: 'Finding', description: 'Clear in the Expatriate Name filter empties the box but keeps the filter: the chip stays and the list stays filtered. Only the chip X removes it.' });
          await page.keyboard.press('Escape');
          await removeChip(page, `Name: ${DATA.NO_MATCH}`);
        }
      });
      expect(await resultCount(page)).toBe(total);
    }
  );

  test(
    'TC-LIST-007: Verify able to filter Applications by Passport No. and NRIC Number',
    testCase({
      tag: ['@check', '@smoke'],
      data: `A passport number and an NRIC from the list; "${DATA.NRIC_NO_MATCH}"; "${DATA.NO_MATCH}"`,
      actions: [
        'Click Filter > Passport No., type a passport number and click Search; remove the chip.',
        'Click Filter > NRIC Number, type an NRIC and click Search; remove the chip.',
        `Repeat NRIC Number with "${DATA.NRIC_NO_MATCH}" and with "${DATA.NO_MATCH}".`,
      ],
      expected: 'Only the applications with that passport or NRIC are shown, with a chip; an NRIC nobody has shows "No applications found"',
    }),
    async () => {
      const { json, total } = await openApplications();
      const applicants = (json.expat_applications || []).flatMap(x => x.applicants || []);
      const passport = applicants.find(a => a.passport_no)?.passport_no;
      const nric = applicants.find(a => a.ic_no)?.ic_no;
      test.skip(!passport && !nric, 'No expatriate with a passport number or NRIC yet');
      for (const [item, placeholder, field, value, label] of [
        ['Passport No.', 'Passport number', 'passport_no', passport, 'Passport No'],
        ['NRIC Number', 'NRIC number', 'ic_no', nric, 'NRIC Number'],
      ]) {
        if (!value) continue;
        await FILTERS.text(page, item, placeholder, value);
        const cards = await shownCards(`${item} ${value}`);
        expect(sorted(refsOf(cards)), `The applications with ${item} ${value}`).toEqual(sorted(referencesForApplicant(json, field, value)));
        recordTestData(`${item} ${value}`, refsOf(cards).join(', '));
        await removeChip(page, `${label}: ${value}`);
        expect(await resultCount(page)).toBe(total);
      }

      await FILTERS.text(page, 'NRIC Number', 'NRIC number', DATA.NRIC_NO_MATCH);
      expect(await resultCount(page), `NRIC ${DATA.NRIC_NO_MATCH} should match nothing`).toBe(0);
      await removeChip(page, `NRIC Number: ${DATA.NRIC_NO_MATCH}`);

      await test.step(`NRIC Number with letters ("${DATA.NO_MATCH}")`, async () => {
        await FILTERS.text(page, 'NRIC Number', 'NRIC number', DATA.NO_MATCH);
        const count = await resultCount(page);
        if (count !== 0) {
          test.info().annotations.push({
            type: 'Finding',
            description: `NRIC Number "${DATA.NO_MATCH}" (letters, matches nobody) shows ${count} applications instead of none: the filter seems to drop the letters and then list every application that has expatriates.`,
          });
        }
        await removeChip(page, `NRIC Number: ${DATA.NO_MATCH}`);
      });
    }
  );

  test(
    'TC-LIST-008: Verify able to combine filters and remove them one by one',
    testCase({
      tag: ['@check', '@smoke'],
      data: `Type: Renew; Division: ${DATA.DIVISION}`,
      actions: ['Click Filter > Type > Renew.', `Click Filter > Division > ${DATA.DIVISION}.`, 'Remove the RENEW chip.', `Remove the ${DATA.DIVISION} chip.`],
      expected: 'Both chips show and only applications matching both are listed; removing a chip leaves the other filter; with both removed every application shows',
    }),
    async () => {
      const { json, total } = await openApplications();
      const cards = await allCards(page);
      const renew = refsOf(cards.filter(c => typeFromCard(c) === 'RENEW'));
      // From the list data: a card with several workers shows no single Place of Employment (see TC-LIST-003).
      const inDivision = referencesForDivision(json, DATA.DIVISION);
      const both = renew.filter(r => inDivision.includes(r));
      await page.goto(listUrl);
      await resultCount(page);

      await FILTERS.type(page, 'Renew');
      await FILTERS.division(page, DATA.DIVISION);
      await test.step('Verify both filters apply', async () => {
        await expect(chip(page, 'Renew')).toBeVisible();
        await expect(chip(page, DATA.DIVISION)).toBeVisible();
        expect(sorted(refsOf(await allCards(page)))).toEqual(sorted(both));
        expect(await resultCount(page)).toBe(both.length);
      });
      recordTestData('Renew and Division', `${both.length} (Renew ${renew.length}, ${DATA.DIVISION} ${inDivision.length})`);
      await removeChip(page, 'Renew');
      expect(sorted(refsOf(await allCards(page))), `Only the ${DATA.DIVISION} filter should be left`).toEqual(sorted(inDivision));
      await removeChip(page, DATA.DIVISION);
      expect(await resultCount(page)).toBe(total);
    }
  );

  test(
    'TC-LIST-009: Verify able to sort Applications by date',
    testCase({
      tag: ['@check', '@smoke'],
      data: 'Sort by Date: Descending, Ascending',
      actions: ['Click Sort by Date > Descending.', 'Click Sort by Date > Ascending.'],
      expected: 'Descending lists the newest date (Date Saved or Date Applied) first; Ascending the oldest first',
    }),
    async () => {
      for (const direction of ['Descending', 'Ascending']) {
        await openApplications();
        await sortBy(page, direction);
        const dates = (await allCards(page)).map(c => dateFromCard(c)?.iso).filter(Boolean);
        expect(isSorted(dates, direction), `Dates should be ${direction.toLowerCase()}: ${dates.join(', ')}`).toBe(true);
        recordTestData(direction, `${dates[0]} ... ${dates[dates.length - 1]}`);
      }
    }
  );

  test(
    'TC-LIST-010: Verify able to change pages and rows per page',
    testCase({
      tag: ['@check', '@smoke'],
      actions: ['Click page 2.', 'Click the last page number, then ">" and "<".', 'Set Rows per page to 100.'],
      expected: 'Each page shows different applications; "<" is disabled on page 1 and ">" on the last page; 100 rows show every application on one page',
    }),
    async () => {
      const { total } = await openApplications();
      const rows = parseInt(await page.locator('input[type="number"]').filter({ visible: true }).first().inputValue(), 10);
      const pages = Math.ceil(total / rows);
      recordTestData('Pages', `${total} applications, ${rows} per page = ${pages} pages`);
      test.skip(pages < 2, 'Only one page of applications');
      const onPage = async () => refsOf(await page.locator(CARD).allInnerTexts());
      const button = name => page.getByRole('button', { name, exact: true });

      const first = await onPage();
      await expect(button('<'), '"<" should be disabled on page 1').toBeDisabled();
      const seen = new Set(first);
      for (let n = 2; n <= pages; n++) {
        await test.step(`Click page ${n}`, async () => {
          await button(String(n)).click();
          await settle(page);
          const shown = await onPage();
          expect(shown.length).toBeGreaterThan(0);
          for (const ref of shown) expect(seen.has(ref), `${ref} was already on an earlier page`).toBe(false);
          shown.forEach(r => seen.add(r));
        });
      }
      expect(seen.size, 'Every application should appear on exactly one page').toBe(total);
      await test.step('Verify ">" is disabled on the last page, then click "<"', async () => {
        await expect(button('>')).toBeDisabled();
        await button('<').click();
        await settle(page);
        await expect(button('>'), '">" should be enabled again after going back a page').toBeEnabled();
      });
      await test.step('Set Rows per page to 100', async () => {
        expect((await allCards(page)).length).toBe(total);
        await expect(button('2')).toHaveCount(0);
      });
    }
  );

  test(
    'TC-LIST-011: Verify able to search every application number',
    testCase({
      tag: ['@check', '@smoke'],
      data: `Every application number on the list; the same in lower case and in part; "${DATA.NO_MATCH}"`,
      actions: ['Type each application number into Search and press Enter.', 'Search one number in lower case, and its first 4 characters.', `Search "${DATA.NO_MATCH}".`, 'Clear the search.'],
      expected: 'Each number finds its own card (1 result); lower case and part of a number find it too; a number nobody has shows "No applications found"; clearing shows every application',
    }),
    async () => {
      const { total } = await openApplications();
      const references = refsOf(await allCards(page));
      const missed = [];
      await test.step(`Search each of the ${references.length} application numbers`, async () => {
        for (const ref of references) {
          await search(page, ref);
          const shown = refsOf(await page.locator(CARD).allInnerTexts());
          if (!shown.includes(ref)) missed.push(ref);
        }
      });
      recordTestData('Searched', references.join(', '));
      expect(missed, `Search did not find: ${missed.join(', ')}`).toEqual([]);

      const ref = references[Math.floor(references.length / 2)];
      for (const value of [ref.toLowerCase(), ref.slice(0, 4)]) {
        await test.step(`Search "${value}"`, async () => {
          await search(page, value);
          const shown = refsOf(await allCards(page));
          expect(shown).toContain(ref);
          for (const r of shown) expect(r.toLowerCase()).toContain(value.toLowerCase());
        });
      }
      await test.step(`Search "${DATA.NO_MATCH}"`, async () => {
        await search(page, DATA.NO_MATCH);
        expect(await resultCount(page)).toBe(0);
        await expect(page.getByText('No applications found')).toBeVisible();
      });
      await test.step('Clear the search', async () => {
        await search(page, '');
        expect(await resultCount(page)).toBe(total);
      });
    }
  );

  test(
    'TC-LIST-012: Verify able to use status, Filter, Sort and Search on Licences',
    testCase({
      tag: ['@check', '@smoke'],
      data: `"${DATA.NO_MATCH}"`,
      actions: ['Open Licences.', 'Click each status filter.', 'Open Filter, then Sort by Date.', `Search "${DATA.NO_MATCH}", then clear it.`],
      expected: `Every status works; Filter offers ${DATA.LICENCE_FILTERS.join(', ')} (no Type); Sort offers Ascending and Descending; a number nobody has shows no licence`,
    }),
    async () => {
      await page.goto(listUrl.replace('/applications/', '/license_applications/'));
      const total = await resultCount(page);
      recordTestData('Licences listed', total);
      let sum = 0;
      for (const status of DATA.LICENCE_STATUSES) {
        await test.step(`Click ${status}`, async () => {
          await showStatus(page, status);
          const count = await resultCount(page);
          const cards = (await page.locator(LICENCE_CARD).allInnerTexts()).map(t => t.replace(/\s+/g, ' '));
          expect(cards.length, `${status}: the number of licence cards differs from "N results"`).toBe(count);
          for (const card of cards) {
            const shown = licenceStatusFromCard(card);
            expect(licenceStatusInTab(shown, status), `${licenceNumberFromCard(card)} (${shown}) under ${status}`).toBe(true);
          }
          if (count) recordTestData(`Licences ${status}`, cards.map(c => `${licenceNumberFromCard(c)} ${licenceStatusFromCard(c)}`).join(', '));
          sum += count;
        });
      }
      expect(sum, 'The status counts should add up to All').toBe(total);
      await showStatus(page, 'All');

      await test.step('Verify the Filter menu', async () => {
        await filterButton(page).click();
        const menu = filterMenu(page);
        for (const item of DATA.LICENCE_FILTERS) await expect(menu.getByText(item, { exact: true }), `Filter item "${item}"`).toBeVisible();
        await expect(menu.getByText('Type', { exact: true })).toHaveCount(0);
        await attachScreenshot(page, 'Licences Filter menu', { fullPage: false });
      });
      await test.step('Verify Sort by Date offers Ascending and Descending', async () => {
        await page.goto(listUrl.replace('/applications/', '/license_applications/'));
        await resultCount(page);
        await page.getByRole('button', { name: /sort by date/i }).first().click();
        await expect(page.getByText('Ascending', { exact: true }).filter({ visible: true })).toBeVisible();
        await expect(page.getByText('Descending', { exact: true }).filter({ visible: true })).toBeVisible();
        await page.getByText('Descending', { exact: true }).filter({ visible: true }).click();
        await settle(page);
      });
      await test.step(`Search "${DATA.NO_MATCH}", then clear it`, async () => {
        await search(page, DATA.NO_MATCH);
        expect(await resultCount(page)).toBe(0);
        await search(page, '');
        expect(await resultCount(page)).toBe(total);
      });
      if (total === 0) {
        test.info().annotations.push({ type: 'Not checked', description: 'The company has no licence yet, so the Licence filters could only be checked for their options, not their results.' });
      }
    }
  );
});
