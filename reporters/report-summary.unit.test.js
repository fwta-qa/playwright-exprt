// Unit tests for report-summary.js. No files, network, clock or .env.
// Run: npm run test:<module>:unit
const test = require('node:test');
const assert = require('node:assert');
const { summaryMarkdown } = require('./report-summary');

const run = { command: 'npm run test:haven', environment: 'demo.sarawakforeignworkers.com', reportFile: 'haven-report-42.html' };
const pass = { id: 'TC-CHECK-001', testCase: 'Verify able to log in', status: { label: 'PASS' }, duration: 25400, errors: [] };
const fail = { id: 'TC-LIST-003', testCase: 'Verify able to remove | filters', status: { label: 'FAIL' }, duration: 1200, errors: ['Error: expected 4\nreceived 3\n  at line 10'] };

test('a passed run shows PASSED, the totals and one row per test', () => {
  const md = summaryMarkdown(run, { passed: 1, failed: 0, known: 0, skipped: 0, duration: 90000 }, [pass]);
  assert.match(md, /^## ✅ PASSED: `npm run test:haven`/);
  assert.match(md, /1 passed, 0 failed, 0 known bug, 0 skipped\/not run · 1\.5 min · demo\.sarawakforeignworkers\.com/);
  assert.match(md, /\| ✅ PASS \| TC-CHECK-001 \| Verify able to log in \| 25\.4s \|/);
  assert.doesNotMatch(md, /Why it failed/);
  assert.match(md, /artifact \*\*haven-report-42\.html\*\*/);
});

test('a failed run lists why each test failed, on one line', () => {
  const md = summaryMarkdown(run, { passed: 1, failed: 1, known: 0, skipped: 0, duration: 1000 }, [pass, fail]);
  assert.match(md, /^## ❌ FAILED/);
  assert.match(md, /\| ❌ FAIL \| TC-LIST-003 \| Verify able to remove \\\| filters \| 1\.2s \|/);
  assert.match(md, /### Why it failed\n\n- \*\*TC-LIST-003\*\*: Error: expected 4\n/);
  assert.doesNotMatch(md, /received 3/);
});

test('a run where nothing ran shows NOT RUN, and the report line is left out without a file', () => {
  const notRun = { ...pass, status: { label: 'NOT RUN' }, duration: 0 };
  const md = summaryMarkdown({ command: 'npx playwright test' }, { passed: 0, failed: 0, known: 0, skipped: 1, duration: 0 }, [notRun]);
  assert.match(md, /^## ⏭️ NOT RUN/);
  assert.match(md, /\| ⏭️ NOT RUN \| TC-CHECK-001 \|/);
  assert.doesNotMatch(md, /artifact/);
});
