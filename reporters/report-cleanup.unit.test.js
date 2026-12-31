// report-cleanup.unit.test.js
// Unit tests for the report clean-up rule. Self-contained: no files, no clock, no settings.
// Run with: npm run test:<module>:unit
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseLimit, reportsToDelete } = require('./report-cleanup');

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2027, 0, 31);
// `n` reports, one per day: r0 is today, r1 yesterday, and so on.
const daily = n => Array.from({ length: n }, (_, i) => ({ file: `r${i}`, time: NOW - i * DAY }));

test('keeps the newest 10 and deletes the rest', () => {
  const deleted = reportsToDelete(daily(13), { keep: 10, maxAgeDays: 0, now: NOW });
  assert.deepEqual(deleted, ['r10', 'r11', 'r12']);
});

test('deletes reports older than 30 days even when fewer than 10', () => {
  const reports = [
    { file: 'new', time: NOW - 2 * DAY },
    { file: 'day30', time: NOW - 30 * DAY },
    { file: 'day31', time: NOW - 31 * DAY },
  ];
  assert.deepEqual(reportsToDelete(reports, { keep: 10, maxAgeDays: 30, now: NOW }), ['day31']);
});

test('applies both limits together', () => {
  const reports = [...daily(5), { file: 'old', time: NOW - 40 * DAY }];
  assert.deepEqual(reportsToDelete(reports, { keep: 3, maxAgeDays: 30, now: NOW }), ['r3', 'r4', 'old']);
});

test('order of the input does not matter', () => {
  const reports = daily(12).reverse();
  assert.deepEqual(reportsToDelete(reports, { keep: 10, maxAgeDays: 0, now: NOW }), ['r10', 'r11']);
});

test('never deletes a protected report, such as the one just written', () => {
  const reports = [{ file: 'just-written', time: NOW - 60 * DAY }, ...daily(2)];
  assert.deepEqual(reportsToDelete(reports, { keep: 1, maxAgeDays: 30, now: NOW, protect: ['just-written'] }), ['r1']);
});

test('0 turns a limit off', () => {
  const reports = [...daily(15), { file: 'old', time: NOW - 400 * DAY }];
  assert.deepEqual(reportsToDelete(reports, { keep: 0, maxAgeDays: 0, now: NOW }), []);
  assert.deepEqual(reportsToDelete(reports, { keep: 0, maxAgeDays: 30, now: NOW }), ['old']);
});

test('an empty folder deletes nothing', () => {
  assert.deepEqual(reportsToDelete([], { keep: 10, maxAgeDays: 30, now: NOW }), []);
});

test('parseLimit reads the settings', () => {
  assert.equal(parseLimit(undefined, 10), 10);
  assert.equal(parseLimit('', 10), 10);
  assert.equal(parseLimit('  ', 30), 30);
  assert.equal(parseLimit('5', 10), 5);
  assert.equal(parseLimit('0', 10), 0);
  assert.equal(parseLimit('-3', 10), 10);
  assert.equal(parseLimit('abc', 10), 10);
  assert.equal(parseLimit('2.5', 10), 10);
});
