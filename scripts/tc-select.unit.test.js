// Unit tests for tc-select.js. No files, network, clock or .env.
// Run: npm run test:exprt:unit
const test = require('node:test');
const assert = require('node:assert');
const { parseIds, withCompanions, listTestCases, selectTestCases, playwrightArgs, formatList } = require('./tc-select');

const LIST = {
  suites: [
    { specs: [], suites: [{ specs: [
      { title: 'TC-CHECK-001: Verify able to log in', tests: [{ projectName: 'check' }] },
      { title: 'TC-CHECK-005: Verify able to open an application', tests: [{ projectName: 'check' }] },
    ] }] },
    { suites: [{ specs: [
      { title: 'TC-AL-009: Verify able to submit with HOR', tests: [{ projectName: 'autofill' }] },
      { title: 'TC-AL-012: Verify able to submit with 2 work experiences', tests: [{ projectName: 'autofill' }] },
      { title: 'A helper without an ID', tests: [{ projectName: 'autofill' }] },
    ] }] },
    { suites: [{ specs: [{ title: 'TC-ADMIN-001: Verify able to approve', tests: [{ projectName: 'admin' }] }] }] },
  ],
};

test('reads IDs in any case, separated by spaces or commas, without duplicates', () => {
  assert.deepStrictEqual(parseIds(['tc-al-009', 'TC-AL-012,TC-AL-009']), { ids: ['TC-AL-009', 'TC-AL-012'], invalid: [] });
  assert.deepStrictEqual(parseIds(['tc-autofill-007B']), { ids: ['TC-AUTOFILL-007b'], invalid: [] });
  assert.deepStrictEqual(parseIds(['TC-AL-9', 'hello']), { ids: [], invalid: ['TC-AL-9', 'hello'] });
});

test('adds TC-CHECK-001 to another health check test, once', () => {
  assert.deepStrictEqual(withCompanions(['TC-CHECK-005']).ids, ['TC-CHECK-001', 'TC-CHECK-005']);
  assert.strictEqual(withCompanions(['TC-CHECK-005']).notes.length, 1);
  assert.deepStrictEqual(withCompanions(['TC-CHECK-001', 'TC-CHECK-005']), { ids: ['TC-CHECK-001', 'TC-CHECK-005'], notes: [] });
  assert.deepStrictEqual(withCompanions(['TC-AL-009']), { ids: ['TC-AL-009'], notes: [] });
});

test('finds the project of each ID and reports unknown IDs', () => {
  const cases = listTestCases(LIST);
  assert.strictEqual(cases.length, 5, 'titles without an ID are left out');
  const picked = selectTestCases(cases, ['TC-ADMIN-001', 'TC-AL-012', 'TC-AL-099']);
  assert.deepStrictEqual(picked.projects, ['autofill', 'admin'], 'in the order of the config');
  assert.deepStrictEqual(picked.found.map(f => f.id), ['TC-AL-012', 'TC-ADMIN-001']);
  assert.deepStrictEqual(picked.missing, ['TC-AL-099']);
});

test('builds the playwright arguments', () => {
  assert.deepStrictEqual(playwrightArgs({ projects: ['autofill'], ids: ['TC-AL-009', 'TC-AL-012'], extra: ['--headed'] }), [
    'test', '--project=autofill', '--no-deps', '--grep=(^|\\s)(TC-AL-009|TC-AL-012):', '--headed',
  ]);
  const grep = new RegExp(playwrightArgs({ projects: [], ids: ['TC-AL-001'] })[2].slice('--grep='.length));
  assert.ok(grep.test('autofill AL application (employer) TC-AL-001: Verify able to submit'));
  assert.ok(!grep.test('TC-AL-0011: something'), 'does not match a longer ID');
});

test('lists the test cases by project', () => {
  assert.strictEqual(formatList(listTestCases(LIST)),
    '[check]\n  TC-CHECK-001: Verify able to log in\n  TC-CHECK-005: Verify able to open an application\n\n' +
    '[autofill]\n  TC-AL-009: Verify able to submit with HOR\n  TC-AL-012: Verify able to submit with 2 work experiences\n\n' +
    '[admin]\n  TC-ADMIN-001: Verify able to approve');
});
