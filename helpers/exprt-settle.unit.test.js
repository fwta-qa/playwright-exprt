// Unit tests for the rule in exprt-settle.js. No files, network, clock or .env.
// Run: npm run test:exprt:unit
const test = require('node:test');
const assert = require('node:assert');
const { isSettled } = require('./exprt-settle');

const base = { startedAt: 1000, minMs: 250, quietMs: 150 };

test('waits at least the minimum, so a request the click triggers can start', () => {
  assert.strictEqual(isSettled({ ...base, now: 1100, inFlight: 0, lastActivityAt: 0 }), false);
  assert.strictEqual(isSettled({ ...base, now: 1250, inFlight: 0, lastActivityAt: 0 }), true);
});

test('waits while a request is in flight, however long it takes', () => {
  assert.strictEqual(isSettled({ ...base, now: 9000, inFlight: 1, lastActivityAt: 1300 }), false);
});

test('waits a quiet moment after the last request, in case another follows', () => {
  assert.strictEqual(isSettled({ ...base, now: 1500, inFlight: 0, lastActivityAt: 1400 }), false);
  assert.strictEqual(isSettled({ ...base, now: 1550, inFlight: 0, lastActivityAt: 1400 }), true);
});

test('uses the default minimum and quiet time when none are given', () => {
  assert.strictEqual(isSettled({ now: 1200, startedAt: 1000, inFlight: 0, lastActivityAt: 0 }), false);
  assert.strictEqual(isSettled({ now: 1300, startedAt: 1000, inFlight: 0, lastActivityAt: 0 }), true);
});
