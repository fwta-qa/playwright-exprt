// Unit tests for exprt-session.js. No files, network, clock or .env.
// Run: npm run test:exprt:unit
const test = require('node:test');
const assert = require('node:assert');
const { isUsableSession } = require('./exprt-session');

const NOW = 1_800_000_000_000;
const HOUR = 60 * 60 * 1000;
const WHO = { email: 'qa@example.com', company: 'ACME SDN BHD', now: NOW, maxAgeMs: HOUR };
const saved = (over = {}) => ({
  savedAt: NOW - 10 * 60 * 1000,
  email: 'qa@example.com',
  company: 'ACME SDN BHD',
  url: 'https://demo.example.com/sansols/expat/applications/',
  origins: [{ origin: 'https://demo.example.com', localStorage: [{ name: 'ssoauthToken', value: 'x' }] }],
  ...over,
});

test('reuses a recent session of the same account and company', () => {
  assert.strictEqual(isUsableSession(saved(), WHO), true);
  assert.strictEqual(isUsableSession(saved({ email: 'QA@Example.com' }), WHO), true, 'email case does not matter');
  assert.strictEqual(isUsableSession(saved({ savedAt: NOW - HOUR }), WHO), true, 'exactly the maximum age');
});

test('does not reuse an old, foreign or empty session', () => {
  assert.strictEqual(isUsableSession(saved({ savedAt: NOW - HOUR - 1 }), WHO), false, 'too old');
  assert.strictEqual(isUsableSession(saved({ savedAt: NOW + 1000 }), WHO), false, 'saved in the future');
  assert.strictEqual(isUsableSession(saved({ savedAt: 'x' }), WHO), false, 'no time');
  assert.strictEqual(isUsableSession(saved({ email: 'other@example.com' }), WHO), false, 'other account');
  assert.strictEqual(isUsableSession(saved({ company: 'OTHER' }), WHO), false, 'other company');
  assert.strictEqual(isUsableSession(saved({ origins: [] }), WHO), false, 'no storage');
  assert.strictEqual(isUsableSession(saved({ origins: [{ origin: 'x', localStorage: [] }] }), WHO), false, 'empty storage');
  assert.strictEqual(isUsableSession(saved({ url: '' }), WHO), false, 'no address');
  assert.strictEqual(isUsableSession(null, WHO), false);
});
