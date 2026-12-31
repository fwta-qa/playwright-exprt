// Unit tests for report-name.js. No files, network, clock or .env.
// Run: npm run test:<module>:unit
const test = require('node:test');
const assert = require('node:assert');
const { DIRECT_RUN, reportFolder, reportCommand, showReportCommand } = require('./report-name');

test('the replay hint points to the module report script', () => {
  assert.strictEqual(showReportCommand('haven'), 'npm run report:haven');
  assert.strictEqual(showReportCommand('EXPRT'), 'npm run report:exprt');
  assert.strictEqual(showReportCommand(undefined), 'npx playwright show-report');
  assert.strictEqual(showReportCommand('bad name;rm'), 'npx playwright show-report');
});

test('the folder is named after the npm script, with ":" replaced', () => {
  assert.strictEqual(reportFolder('test:haven'), 'test-haven');
  assert.strictEqual(reportFolder('test:haven:smoke'), 'test-haven-smoke');
  assert.strictEqual(reportFolder('test:haven:autofill:negative'), 'test-haven-autofill-negative');
});

test('a :headed script shares the folder of its base script', () => {
  assert.strictEqual(reportFolder('test:haven:smoke:headed'), 'test-haven-smoke');
  assert.strictEqual(reportFolder('test:haven:headed'), 'test-haven');
  assert.strictEqual(reportCommand('test:haven:smoke:headed'), 'npm run test:haven:smoke:headed');
});

test('npx playwright test (npm_lifecycle_event "npx") counts as a direct run', () => {
  assert.strictEqual(reportFolder('npx'), DIRECT_RUN);
  assert.strictEqual(reportCommand('npx'), 'npx playwright test');
});

test('a run without an npm script goes to the direct-run folder', () => {
  assert.strictEqual(reportFolder(undefined), DIRECT_RUN);
  assert.strictEqual(reportFolder(''), DIRECT_RUN);
  assert.strictEqual(reportFolder('   '), DIRECT_RUN);
  assert.strictEqual(reportFolder(':::'), DIRECT_RUN);
});

test('characters that are not safe in a folder name become "-"', () => {
  assert.strictEqual(reportFolder('test:haven/../x'), 'test-haven-x');
  assert.strictEqual(reportFolder('..'), DIRECT_RUN);
  assert.strictEqual(reportFolder('a b*c'), 'a-b-c');
});

test('the heading shows the command that was run', () => {
  assert.strictEqual(reportCommand('test:haven:smoke'), 'npm run test:haven:smoke');
  assert.strictEqual(reportCommand(undefined), 'npx playwright test');
});
