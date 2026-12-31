// helpers/test-case.js
// What the report needs from each test: the UAT details (Test Data, User Actions, Expected Results),
// the actual values used in a run, and screenshots embedded in the report.
// Same helpers as HAVEN (test-files/helpers/haven-auth.js there).
const { test } = require('@playwright/test');

// Test details shown in the report's UAT table. Pass the result as the test's details argument:
//   test('TC-AL-001: Verify able to ...', testCase({ tag, data, actions, expected, scenario }), async () => {})
//   tag       '@autofill' or ['@autofill', '@smoke']
//   data      fixed test data (leave out if there is none)
//   actions   the user actions, one string per step (numbered in the report)
//   expected  the expected result, one short line
//   scenario  optional longer details, shown under the table
function testCase({ tag, data, actions = [], expected, scenario }) {
  const annotation = [];
  if (data) annotation.push({ type: 'Test data', description: data });
  if (actions.length) annotation.push({ type: 'User actions', description: actions.join('\n') });
  annotation.push({ type: 'Expected result', description: expected });
  if (scenario) annotation.push({ type: 'Scenario', description: scenario });
  return { tag, annotation };
}

// Adds an actual value used in this run (for example the application reference) to the Test Data column.
function recordTestData(label, value) {
  if (value === undefined || value === null || value === '') return;
  test.info().annotations.push({ type: 'Test data', description: `${label}: ${value}` });
}

// Takes a screenshot and attaches it to the running test, so it is embedded in the report.
// Never fails the test: a page that is closing or gone just gives no screenshot.
async function attachScreenshot(page, name, { fullPage = true } = {}) {
  try {
    const body = await page.screenshot({ fullPage });
    await test.info().attach(name, { body, contentType: 'image/png' });
  } catch {
    // no screenshot
  }
}

module.exports = { testCase, recordTestData, attachScreenshot };
